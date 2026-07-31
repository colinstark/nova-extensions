defmodule NovaFixture.Demo do
  @moduledoc "Exercises highlighting, symbols, folding, and completion."

  defstruct [:name, enabled: true]

  @spec greeting(String.t()) :: String.t()
  def greeting(name) when is_binary(name) do
    "Hello, #{name}"
  end

  def classify(value) do
    case value do
      nil -> :missing
      number when is_number(number) -> {:number, number}
      _ -> :other
    end
  end
end
