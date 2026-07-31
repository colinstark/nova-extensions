-module(demo_store).
-behaviour(gen_server).

-include("demo_store.hrl").

-export([start_link/0, put/2, get/1, all/0, persist/1]).
-export([init/1, handle_call/3, handle_cast/2, handle_info/2,
         terminate/2, code_change/3]).
-export_type([key/0, value/0, entry/0, state/0]).

-type key() :: term().
-type value() :: term().
-type entry() :: #entry{}.
-opaque state() :: #{table := ets:tid()}.

-spec start_link() -> gen_server:start_ret().
start_link() ->
    gen_server:start_link({local, ?MODULE}, ?MODULE, [], []).

-spec put(key(), value()) -> ok.
put(Key, Value) ->
    gen_server:call(?MODULE, {put, Key, Value}, ?DEFAULT_TIMEOUT).

-spec get(key()) -> {ok, value()} | error.
get(Key) ->
    case ets:lookup(?TABLE, Key) of
        [#entry{value = Value}] -> {ok, Value};
        [] -> error
    end.

-spec all() -> [entry()].
all() ->
    ets:tab2list(?TABLE).

-spec persist(file:filename_all()) -> ok | {error, term()}.
persist(Path) ->
    case dets:open_file(?MODULE, [{file, Path}, {type, set}]) of
        {ok, Table} ->
            lists:foreach(
                fun(#entry{key = Key} = Entry) ->
                    ok = dets:insert(Table, {Key, Entry})
                end,
                all()
            ),
            dets:close(Table);
        Error ->
            Error
    end.

-spec init(list()) -> {ok, state()}.
init([]) ->
    Table = ets:new(?TABLE, [named_table, public, set, {keypos, #entry.key}]),
    {ok, #{table => Table}}.

handle_call({put, Key, Value}, _From, State) ->
    true = ets:insert(
        ?TABLE,
        #entry{key = Key, value = Value, inserted_at = erlang:system_time(second)}
    ),
    {reply, ok, State};
handle_call(_Request, _From, State) ->
    {reply, error, State}.

handle_cast(_Request, State) ->
    {noreply, State}.

handle_info(_Message, State) ->
    {noreply, State}.

terminate(_Reason, _State) ->
    ok.

code_change(_OldVersion, State, _Extra) ->
    {ok, State}.
