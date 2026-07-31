;; Copyright (c) Facebook, Inc. and its affiliates.
;; Licensed under the Apache License, Version 2.0.
;;
;; Adapted from WhatsApp/tree-sitter-erlang for Nova's selector vocabulary.

[(string) (multi_string) (macro_string)] @string
(char) @value.number
[(integer) (float)] @value.number
(var) @identifier.variable
(atom) @value.symbol
[(comment) (shebang)] @comment

(fa fun: (atom) @identifier.function)
(type_name name: (atom) @identifier.type)
(call expr: (atom) @identifier.function)
(function_clause name: (atom) @identifier.function)
(internal_fun fun: (atom) @identifier.function)
(binary_op_expr
  lhs: (atom) @identifier.function
  rhs: (integer))

(remote_module module: (atom) @identifier.type)
(remote fun: (atom) @identifier.function)
(module name: (atom) @identifier.type)

(macro_call_expr name: [(var) (atom)] @identifier.constant)
(record_field_name name: (atom) @identifier.property)
(record_name name: (atom) @identifier.type)
(record_decl name: (atom) @identifier.type)
(record_decl name: (macro_call_expr name: (var) @identifier.constant))
(record_field name: (atom) @identifier.property)

(module_attribute name: (atom) @identifier.type)
(behaviour_attribute name: (atom) @identifier.type)
(import_attribute module: (atom) @identifier.type)

(spec fun: (atom) @identifier.function)
(spec
  module: (module name: (atom) @identifier.type)
  fun: (atom) @identifier.function)
(callback fun: (atom) @identifier.function)

(type_alias name: (type_name name: (atom) @identifier.type))
(opaque name: (type_name name: (atom) @identifier.type))
(nominal name: (type_name name: (atom) @identifier.type))

(wild_attribute name: (attr_name name: (atom) @keyword.modifier))

(pp_ifdef name: (_) @identifier.constant)
(pp_ifndef name: (_) @identifier.constant)
(pp_undef name: (_) @identifier.constant)
(pp_define
  lhs: (macro_lhs
    name: [(var) (atom)] @identifier.constant))

[
  "module"
  "export"
  "export_type"
  "export_record"
  "import"
  "import_record"
  "record"
  "type"
  "opaque"
  "nominal"
  "spec"
  "callback"
  "optional_callbacks"
  "behaviour"
  "behavior"
] @keyword

[
  "compile"
  "deprecated"
  "feature"
  "file"
  "include"
  "include_lib"
  "define"
  "undef"
  "ifdef"
  "ifndef"
  "endif"
] @keyword.modifier

[
  "after"
  "begin"
  "case"
  "catch"
  "end"
  "fun"
  "if"
  "maybe"
  "of"
  "receive"
  "try"
  "when"
] @keyword

(pp_if "if" @keyword.modifier)
(pp_elif "elif" @keyword.modifier)
(pp_else "else" @keyword.modifier)
(maybe_expr "else" @keyword)

["andalso" "orelse"] @keyword.modifier

[
  "!"
  "->"
  "<-"
  "<:-"
  "<:="
  "?="
  "#"
  "::"
  ":="
  ":>"
  "|"
  ":"
  "="
  "=>"
  ":="
  "==>>"
  "||"
  "&&"
  "+"
  "-"
  "bnot"
  "not"
  "/"
  "*"
  "div"
  "rem"
  "band"
  "and"
  "bor"
  "bxor"
  "bsl"
  "bsr"
  "or"
  "xor"
  "++"
  "--"
  "=="
  "/="
  "=<"
  "<"
  ">="
  ">"
  "=:="
  "=/="
] @operator

["," "." ";"] @punctuation.delimiter
