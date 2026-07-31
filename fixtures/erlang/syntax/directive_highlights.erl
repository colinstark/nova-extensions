-module(directive_highlights).
-export([negative/1]).

-spec negative(integer()) -> integer().
-type signed_integer() :: integer().

-include("directive_highlights.hrl").
-define(ENABLED, true).
-if(?ENABLED).
-endif.
-project_metadata(experimental).

negative(Value) ->
    Result = geometry:area({rectangle, 10, 5}),
    if
        Value < 0 -> Result + Value - 1;
        true -> Value
    end.
