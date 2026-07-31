;; Copyright (c) Facebook, Inc. and its affiliates.
;; Licensed under the Apache License, Version 2.0.
;;
;; Adapted from WhatsApp/tree-sitter-erlang for Nova's selector vocabulary.

[(string) (multi_string) (macro_string)] @string
(char) @value.number
[(integer) (float)] @value.number
((var) @identifier.variable
 (#not-match? @identifier.variable "^_")
 (#not-has-parent? @identifier.variable "attr_name"))
((var) @comment.unused
 (#match? @comment.unused "^_")
 (#not-has-parent? @comment.unused
   "attr_name"
   "macro_call_expr"
   "macro_lhs"))
((atom) @value.symbol
 (#not-match? @value.symbol "^(true|false)$")
 (#not-has-parent? @value.symbol
   "attr_name"
   "behaviour_attribute"
   "call"
   "callback"
   "deprecated_fa"
   "deprecated_module"
   "export_record_attribute"
   "external_fun"
   "fa"
   "function_clause"
   "import_attribute"
   "import_record_names"
   "internal_fun"
   "macro_call_expr"
   "module"
   "module_attribute"
   "record_decl"
   "record_field"
   "record_field_name"
   "record_name"
   "qualified_record_name"
   "remote_module"
   "spec"
   "type_name"))
;; Erlang represents booleans as atoms, but their language-level role is a
;; boolean value. Keep them distinct from the generic symbolic-atom capture.
((atom) @value.boolean
 (#match? @value.boolean "^(true|false)$"))
[(comment) (shebang)] @comment

(export_attribute funs: (fa fun: (atom) @identifier.function))
(import_attribute funs: (fa fun: (atom) @identifier.function))
(optional_callbacks_attribute
  callbacks: (fa fun: (atom) @identifier.function))
(export_type_attribute types: (fa fun: (atom) @identifier.type))
(export_record_attribute records: (atom) @identifier.type)
(import_record_names names: (atom) @identifier.type)
(deprecated_fa fun: (atom) @identifier.function)
(deprecated_module module: (atom) @identifier.type)
(type_name name: (atom) @identifier.type)
((call expr: (atom) @identifier.function)
  (#not-match? @identifier.function
    "^(module|export|export_type|export_record|import|import_record|record|type|opaque|nominal|spec|callback|optional_callbacks|behaviour|behavior|compile|deprecated|feature|file|include|include_lib|define|undef|ifdef|ifndef|if|elif|else|endif)$"))
(function_clause name: (atom) @identifier.function)
(internal_fun fun: (atom) @identifier.function)
(external_fun fun: (atom) @identifier.function)
(binary_op_expr
  lhs: (atom) @identifier.function
  rhs: (integer))

(remote_module module: (atom) @identifier.type)
(remote fun: (atom) @identifier.function)
(module name: (atom) @identifier.type)

(macro_call_expr name: [(var) (atom)] @identifier.constant)
(record_field_name name: (atom) @identifier.property)
(record_name name: (atom) @identifier.type)
(qualified_record_name name: (atom) @identifier.type)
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

;; Attribute heads are structural modifiers. Keep both the leading hyphen and
;; name vivid across themes instead of inheriting comment-like directive styles.
(module_attribute "-" @keyword.modifier)
(behaviour_attribute "-" @keyword.modifier)
(export_attribute "-" @keyword.modifier)
(import_attribute "-" @keyword.modifier)
(import_record_attribute "-" @keyword.modifier)
(optional_callbacks_attribute "-" @keyword.modifier)
(export_type_attribute "-" @keyword.modifier)
(export_record_attribute "-" @keyword.modifier)
(compile_options_attribute "-" @keyword.modifier)
(file_attribute "-" @keyword.modifier)
(deprecated_attribute "-" @keyword.modifier)
(feature_attribute "-" @keyword.modifier)
(type_alias "-" @keyword.modifier)
(nominal "-" @keyword.modifier)
(opaque "-" @keyword.modifier)
(record_decl "-" @keyword.modifier)
(spec "-" @keyword.modifier)
(callback "-" @keyword.modifier)
(pp_include "-" @keyword.modifier)
(pp_include_lib "-" @keyword.modifier)
(pp_undef "-" @keyword.modifier)
(pp_ifdef "-" @keyword.modifier)
(pp_ifndef "-" @keyword.modifier)
(pp_else "-" @keyword.modifier)
(pp_endif "-" @keyword.modifier)
(pp_if "-" @keyword.modifier)
(pp_elif "-" @keyword.modifier)
(pp_define "-" @keyword.modifier)
(attr_name
  "-" @keyword.modifier
  name: (_) @keyword.modifier)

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
  "of"
  "try"
  "when"
] @keyword

(if_expr "if" @keyword)
(clause_body "->" @keyword)
(type_sig "->" @operator)
(fun_type_sig "->" @operator)

;; Process and recovery boundaries carry the same semantic accent used for
;; other control-flow boundaries rather than ordinary operator styling.
(receive_expr "receive" @keyword.modifier)
(maybe_expr "maybe" @keyword.modifier)
(binary_op_expr "!" @keyword.modifier)

;; Comprehension generators and separators are executable flow boundaries.
(generator ["<-" "<:-"] @keyword.modifier)
(b_generator ["<=" "<:="] @keyword.modifier)
(map_generator ["<-" "<:-"] @keyword.modifier)
(lc_exprs "||" @keyword.modifier)
(lc_or_zc_expr "&&" @keyword.modifier)

(pp_if "if" @keyword.modifier)
(pp_elif "elif" @keyword.modifier)
(pp_else "else" @keyword.modifier)
(maybe_expr "else" @keyword)

["andalso" "orelse"] @keyword.modifier

[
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
  "+"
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

;; Do not give recovered top-level directives a competing operator capture.
;; Nova keeps the operator style when an anonymous token has both selectors.
((unary_op_expr
    "-" @operator
    operand: (_) @_unary_operand)
  (#not-match? @_unary_operand
    "^(module|export|export_type|export_record|import|import_record|record|type|opaque|nominal|spec|callback|optional_callbacks|behaviour|behavior|compile|deprecated|feature|file|include|include_lib|define|undef|ifdef|ifndef|if|elif|else|endif)[[:space:]]*\\("))

(binary_op_expr "-" @operator)

;; Tutorial and scratch files often concatenate REPL expressions and multiple
;; modules. In that recovery state the grammar sees `-module(...)` as a unary
;; call. Match the known directive names without Nova-unsupported ancestor
;; predicates; the generic operator pattern above excludes the same names.
(unary_op_expr
    "-" @keyword.modifier
    operand: (call expr: (atom) @keyword.modifier) @_directive_call
  (#match? @_directive_call
    "^(module|export|export_type|export_record|import|import_record|record|type|opaque|nominal|spec|callback|optional_callbacks|behaviour|behavior|compile|deprecated|feature|file|include|include_lib|define|undef|ifdef|ifndef|if|elif|else|endif)[[:space:]]*\\("))

["," "." ";"] @punctuation.delimiter
