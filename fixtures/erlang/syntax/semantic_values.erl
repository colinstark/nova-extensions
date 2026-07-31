-module(semantic_values).
-export([classify/1]).

classify(Value) when is_atom(Value) ->
    case Value of
        true -> [];
        false -> [true];
        spaced_empty -> [ ];
        ordinary_atom -> [head | tail]
    end.
