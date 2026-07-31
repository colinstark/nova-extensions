ok.

%% These intentionally follow an expression so Tree-sitter exercises its
%% top-level unary-call recovery path, as happens in tutorial scratch files.
-module(recovered_module).
-export([run/0]).

%% This is not a directive and must retain normal operator/function semantics.
-helper().
