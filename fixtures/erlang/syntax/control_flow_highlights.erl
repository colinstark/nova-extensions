-module(control_flow_highlights).
-export([run/3, choose/1]).

-type mapper() :: fun((integer()) -> integer()).
-spec run(pid(), [integer()], map()) -> term().

run(Pid, Values, Map) ->
    Pid ! {values, Values},
    Pairs = [{Value, Value * 2} || Value <- Values],
    StrictPairs = [{Value, Value} || Value <:- Values],
    Bytes = [Byte || <<Byte>> <= <<1, 2, 3>>],
    StrictBytes = [Byte || <<Byte>> <:= <<1, 2, 3>>],
    Zipped = [{Left, Right} || Left <- Values && Right <- Values],
    MapPairs = [{Key, Val} || Key := Val <- Map],
    Updated = Map#{status => ready, count := 2},
    Wrapped = begin Updated end,
    Result = maybe
        {ok, Found} ?= maps:find(value, Wrapped),
        Found
    else
        error -> missing
    end,
    receive
        {reply, Reply} ->
            {ok, Reply, Pairs, StrictPairs, Bytes, StrictBytes, Zipped, MapPairs}
    after 0 ->
        Result
    end.

choose(Value) when Value > 0 andalso Value < 10 ->
    case Value of
        1 -> one;
        _ ->
            if
                Value rem 2 =:= 0 orelse Value =:= 3 -> even_or_three;
                true -> other
            end
    end;
choose(Value) ->
    Handler = fun(Item) -> Item + 1 end,
    try Handler(Value) of
        Next -> Next
    catch
        error:Reason -> {error, Reason}
    after
        ok
    end.
