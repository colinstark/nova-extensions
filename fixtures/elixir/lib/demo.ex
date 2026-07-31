defmodule NovaFixture.Demo do
  @moduledoc "Exercises highlighting, symbols, folding, and completion."

  defstruct name: nil, enabled: true, retries: 3, ratio: 1.5

  @type name :: String.t()
  @typep internal_name :: String.t()
  @opaque token :: reference()
  @callback run(term()) :: term()
  @macrocallback build(Macro.t()) :: Macro.t()
  @optional_callbacks run: 1, build: 1
  @spec greeting(String.t()) :: String.t()
  @impl true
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

  def names(items), do: items |> Enum.map(& &1.name)
end
