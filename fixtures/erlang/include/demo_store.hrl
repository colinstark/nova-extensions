-record(entry, {
    key :: term(),
    value :: term(),
    inserted_at = 0 :: non_neg_integer()
}).

-define(TABLE, demo_store_entries).
-define(DEFAULT_TIMEOUT, 5000).
