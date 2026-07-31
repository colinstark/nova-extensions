-module(ignored_variables).
-export([extract/1, ignore_named/1]).

extract(Person) ->
    {_, {_, {_, Who}, _}, _} = Person,
    Who.

ignore_named({_Expected, Value}) ->
    Value.
