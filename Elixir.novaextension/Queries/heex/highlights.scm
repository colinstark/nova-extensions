; Adapted from phoenixframework/tree-sitter-heex v0.9.0 (MIT).

["<" "<!" "</" ">" "/>"] @tag.bracket
["<:" "</:"] @tag.framework
["<%" "<%=" "<%%" "<%%=" "%>"] @tag.framework

(comment) @comment
(entity) @value.entity
(doctype) @processing.doctype
(ERROR) @error

[(tag_name)
 (component_name)] @tag.name
(slot_name) @tag.framework.name

((attribute
  (attribute_name) @tag.attribute.name
  ["="]? @tag.attribute.operator
  [(attribute_value) @tag.attribute.value
   (quoted_attribute_value
     ["\"" "'"] @tag.attribute.value.delimiter.left
     (attribute_value)? @tag.attribute.value
     ["\"" "'"] @tag.attribute.value.delimiter.right)]?)
 (#not-eq? @tag.attribute.name "class"))

; Static class lists are CSS selector names rather than ordinary attribute
; strings. Capture the whole quoted value so its content and quotes inherit
; one consistent alternate color.
((attribute
  (attribute_name) @tag.attribute.name
  ["="]? @tag.attribute.operator
  [(attribute_value) @style.selector.class
   (quoted_attribute_value) @style.selector.class]?)
 (#eq? @tag.attribute.name "class"))

(special_attribute
  (special_attribute_name) @keyword
  "=" @tag.attribute.operator)
