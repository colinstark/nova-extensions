# Elixir native debugging investigation

Status: deferred; this is not a planned or supported extension feature.

The Elixir extension continues to use Expert for language-server features. It
must not add ElixirLS as a debugging dependency.

`Kernel.dbg/2`, IEx pry, and `IEx.break!/2` provide useful interactive
debugging in a terminal, but they do not implement the Debug Adapter Protocol
required by Nova's Debug Sidebar. Nova tasks are non-interactive, so an IEx pry
session is not a suitable debug-task backend.

Erlang/OTP 28 introduced the experimental native `erl_debugger` API. It can set
line breakpoints, report suspended BEAM processes, inspect stack frames and
registers, and resume execution. A future dependency-free prototype could put
a small, extension-owned DAP adapter between Nova and `erl_debugger`, while
leaving Expert responsible only for LSP features.

Such a prototype would require:

- Erlang/OTP 28 or newer;
- a VM launched with `+D`;
- project modules compiled with `beam_debug_info` and preferably
  `beam_debug_stack`;
- honest capability negotiation for features the native API does not yet
  provide cleanly, including stepping and expression evaluation.

Local investigation with Elixir 1.20 and Erlang/OTP 29 confirmed that Elixir
compilation passes `beam_debug_info` and `beam_debug_stack` through to the BEAM
compiler. The upstream API is explicitly experimental and may change between
OTP releases, so implementation is deferred until its stability and feature
coverage justify maintaining a Nova DAP adapter.

References:

- <https://elixir.hexdocs.pm/debugging.html>
- <https://www.erlang.org/doc/apps/kernel/erl_debugger.html>
- <https://docs.nova.app/extensions/debug-adapters/>
