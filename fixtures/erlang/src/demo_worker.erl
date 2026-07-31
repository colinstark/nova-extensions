-module(demo_worker).

-export([partition/1, await/1, guarded_length/1]).

-spec partition([integer()]) -> {[integer()], [integer()]}.
partition(Values) ->
    Pairs = [{Value, Value rem 2} || Value <- Values],
    {
        maps:get(even, maps:groups_from_list(
            fun({_Value, Remainder}) ->
                case Remainder of
                    0 -> even;
                    _ -> odd
                end
            end,
            Pairs
        ), []),
        [Value || {Value, 1} <- Pairs]
    }.

-spec await(timeout()) -> {ok, term()} | timeout.
await(Timeout) ->
    receive
        {result, Value} ->
            {ok, Value}
    after Timeout ->
        timeout
    end.

-spec guarded_length(term()) -> non_neg_integer().
guarded_length(Value) when is_list(Value) ->
    length(Value);
guarded_length(Value) when is_map(Value) ->
    map_size(Value);
guarded_length(_) ->
    0.
