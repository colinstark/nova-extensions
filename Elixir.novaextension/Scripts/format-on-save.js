const core = require("./core.js");
const { formatEnv } = require("./env.js");

class FormatOnSave {
  constructor() {
    this.disposables = new CompositeDisposable();
    this.saveListeners = new WeakMap();
    /** @type {WeakMap<object, {generation: number, process: object|null}>} */
    this.runs = new WeakMap();
    /** @type {Set<{generation: number, process: object|null}>} */
    this.activeRuns = new Set();
    this.lastWarningKey = null;
  }

  start() {
    this.disposables.add(
      nova.workspace.onDidAddTextEditor(this.didAddTextEditor.bind(this))
    );
  }

  dispose() {
    // Terminate any in-flight formatter so deactivate/reload cannot leave a
    // mix process running and later rewrite a torn-down editor.
    // WeakMap is not iterable, so track live runs in `this.activeRuns`.
    if (this.activeRuns) {
      for (const run of this.activeRuns) {
        // Invalidate isCurrentRun for any still-awaiting formatEditor.
        run.generation = -1;
        if (run.process) {
          try {
            run.process.terminate();
          } catch (error) {
            // ignore
          }
          run.process = null;
        }
      }
      this.activeRuns.clear();
    }
    this.runs = new WeakMap();
    this.disposables.dispose();
  }

  didAddTextEditor(editor) {
    if (this.saveListeners.has(editor)) {
      return;
    }
    const disposable = editor.onWillSave(this.editorWillSave.bind(this));
    this.saveListeners.set(editor, disposable);
    this.disposables.add(disposable);

    // Release the per-editor listener when its tab closes, instead of letting
    // the CompositeDisposable grow for the life of the workspace. The destroy
    // listener is itself tracked and removed, or closing tabs would simply
    // trade one leaked entry per editor for another.
    const destroyListener = editor.onDidDestroy(() => {
      this.saveListeners.delete(editor);
      const run = this.runs.get(editor);
      if (run) {
        run.generation = -1;
        if (run.process) {
          try {
            run.process.terminate();
          } catch (error) {
            // ignore
          }
          run.process = null;
        }
        this.activeRuns.delete(run);
        this.runs.delete(editor);
      }
      this.disposables.remove(disposable);
      disposable.dispose();
      this.disposables.remove(destroyListener);
    });
    this.disposables.add(destroyListener);
  }

  isEnabled() {
    const workspaceValue = nova.workspace.config.get(core.PREFERENCE_KEY);
    const globalValue = nova.config.get(core.PREFERENCE_KEY);
    return core.isFormatEnabled(workspaceValue, globalValue);
  }

  async editorWillSave(editor) {
    if (!this.isEnabled()) {
      return;
    }
    if (!core.isSupportedDocument(editor.document)) {
      return;
    }

    const previous = this.runs.get(editor);
    if (previous && previous.process) {
      try {
        previous.process.terminate();
      } catch (error) {
        // ignore
      }
      previous.process = null;
    }
    if (previous) {
      this.activeRuns.delete(previous);
    }

    // New run keeps a higher generation so a late onDidExit from `previous`
    // fails isCurrentRun and does not rewrite the buffer.
    const run = {
      generation: previous ? previous.generation + 1 : 1,
      process: null,
    };
    this.runs.set(editor, run);
    this.activeRuns.add(run);

    try {
      await this.formatEditor(editor, run);
    } catch (error) {
      this.handleFailure(editor, error);
    } finally {
      this.activeRuns.delete(run);
      if (this.runs.get(editor) === run) {
        this.runs.delete(editor);
      }
    }
  }

  async formatEditor(editor, run) {
    const document = editor.document;
    const path = document.path;
    const original = editor.getTextInRange(new Range(0, document.length));

    const projectRoot = core.resolveFormatRoot(
      nova.path.dirname(path),
      nova.workspace.path || null,
      {
        join: (...parts) => nova.path.join(...parts),
        dirname: (p) => nova.path.dirname(p),
        pathExists: (candidate) => {
          try {
            return Boolean(nova.fs.stat(candidate));
          } catch (error) {
            return false;
          }
        },
      }
    );

    let formatted;
    try {
      formatted = await this.runFormatter(
        core.buildMixFormatArgs(path),
        original,
        projectRoot,
        editor,
        run
      );
    } catch (error) {
      if (error && error.cancelled) {
        return;
      }
      throw error;
    }

    if (!this.isCurrentRun(editor, run)) {
      return;
    }

    // Backstop for Mix progress output leaking onto stdout. MIX_QUIET should
    // prevent this; if it ever gets through, refuse the edit rather than write
    // "==> dep / Compiling 1 file (.ex)" into the user's file.
    if (core.looksLikeMixNoise(formatted, original)) {
      const err = new Error(
        "mix format stdout contained Mix progress output; refusing to rewrite the buffer"
      );
      err.code = "noise";
      throw err;
    }

    const current = editor.getTextInRange(new Range(0, editor.document.length));
    if (!core.shouldReplaceBuffer(original, current, formatted)) {
      if (formatted === original) {
        this.clearWarning();
      }
      return;
    }

    const replacement = core.computeReplacement(original, formatted);
    if (!replacement) {
      this.clearWarning();
      return;
    }

    const cursor = editor.selectedRange.end;
    await editor.edit((edit) => {
      edit.replace(new Range(replacement.start, replacement.end), replacement.text);
    });
    const position = Math.min(
      core.mapOffsetThroughReplacement(cursor, replacement),
      editor.document.length
    );
    editor.selectedRanges = [new Range(position, position)];
    this.clearWarning();
  }

  isCurrentRun(editor, run) {
    const current = this.runs.get(editor);
    return Boolean(current && current.generation === run.generation);
  }

  runFormatter(args, input, cwd, editor, run) {
    return new Promise((resolve, reject) => {
      let process;
      try {
        process = new Process("/usr/bin/env", {
          args: args,
          cwd: cwd || undefined,
          env: formatEnv(),
          stdio: ["pipe", "pipe", "pipe"],
        });
      } catch (error) {
        reject(this.normalizeLaunchError(error));
        return;
      }

      run.process = process;

      let stdout = "";
      let stderr = "";
      let settled = false;

      const finish = (fn, value) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        if (run.process === process) {
          run.process = null;
        }
        fn(value);
      };

      const timer = setTimeout(() => {
        try {
          process.terminate();
        } catch (error) {
          // ignore
        }
        const err = new Error(
          `mix format timed out after ${core.TIMEOUT_MS}ms`
        );
        err.code = "timeout";
        finish(reject, err);
      }, core.TIMEOUT_MS);

      process.onStdout((line) => {
        stdout += line;
      });
      process.onStderr((line) => {
        stderr += line;
      });
      process.onDidExit((status) => {
        if (!this.isCurrentRun(editor, run)) {
          const err = new Error("cancelled");
          err.cancelled = true;
          finish(reject, err);
          return;
        }
        if (status === 0) {
          finish(resolve, stdout);
          return;
        }
        const message =
          (stderr && stderr.trim()) ||
          (stdout && stdout.trim()) ||
          `mix format exited with status ${status}`;
        const err = new Error(message);
        err.status = status;
        err.code = status === 127 ? "not-found" : "exit";
        finish(reject, err);
      });

      try {
        process.start();
      } catch (error) {
        finish(reject, this.normalizeLaunchError(error));
        return;
      }

      try {
        const writer = process.stdin.getWriter();
        writer.write(input).then(
          () => writer.close(),
          (writeError) => {
            try {
              process.terminate();
            } catch (error) {
              // ignore
            }
            finish(reject, writeError);
          }
        );
      } catch (error) {
        try {
          process.terminate();
        } catch (terminateError) {
          // ignore
        }
        finish(reject, error);
      }
    });
  }

  normalizeLaunchError(error) {
    const err = new Error(
      error && error.message ? error.message : "Unable to start mix format"
    );
    err.code = "not-found";
    return err;
  }

  handleFailure(editor, error) {
    if (error && error.cancelled) {
      return;
    }
    const path = editor.document && editor.document.path;
    const detail =
      error && error.stack
        ? String(error.stack)
        : error && error.message
          ? String(error.message)
          : String(error);
    console.error(
      `Elixir format-on-save failed for ${path || "(unknown)"}: ${detail}`
    );

    let userMessage = "mix format failed; saved without formatting.";
    if (error && error.code === "timeout") {
      userMessage = "mix format timed out; saved without formatting.";
    } else if (error && error.code === "not-found") {
      userMessage =
        "mix was not found on PATH; saved without formatting. Install Elixir with mise, asdf, or Homebrew, or add mix to Nova's Tools/bin.";
    } else if (error && error.code === "noise") {
      userMessage =
        "mix format returned Mix build output instead of formatted code; saved without formatting.";
    }

    if (this.lastWarningKey === userMessage) {
      return;
    }
    this.lastWarningKey = userMessage;

    const request = new NotificationRequest("elixir-format-on-save");
    request.title = "Elixir";
    request.body = userMessage;
    nova.notifications.add(request).catch((notifyError) => {
      console.error(notifyError);
    });
  }

  clearWarning() {
    this.lastWarningKey = null;
    try {
      nova.notifications.cancel("elixir-format-on-save");
    } catch (error) {
      // ignore
    }
  }
}

module.exports = { FormatOnSave };
