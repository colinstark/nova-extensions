#!/usr/bin/env escript
%%! -noshell
-mode(compile).

main(Args) ->
    io:format("args=~p~n", [Args]).
