;; vm.args is line-oriented runtime configuration rather than Erlang source.
;; Capture only stable leaf nodes recovered by the Erlang parser; leave error
;; regions unstyled so incomplete flags retain the editor's normal foreground.

(atom) @identifier
[(integer) (float)] @value.number
[(string) (multi_string)] @string
