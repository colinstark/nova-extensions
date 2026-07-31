defmodule SemanticValues do
  def classify(value) when value in [true, false, nil] do
    case value do
      true -> []
      false -> [true]
      nil -> [ ]
      :ordinary_atom -> [:ordinary_atom]
    end
  end
end
