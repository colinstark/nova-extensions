def render(assigns) do
  ~H"""
  <Layouts.app
    flash={@flash}
    current_scope={@current_scope}
    comparison_role_ids={@comparison_role_ids}
    favorite_role_ids={@favorite_role_ids}
    profile_complete={@profile_complete}
    active_tab={:for_you}
  >
    <div class="space-y-8">
      <h1 class="text-2xl font-bold tracking-tight">{gettext("Your matches")}</h1>

      <p :if={@has_profile && !@loading} class="text-sm text-base-content/70">
        {gettext(
          "Based on your quiz — ranked by how well each role fits how you work and what you care about."
        )}
      </p>

      <.empty_state :if={!@has_profile}>
        <:message>
          {gettext("Take the test to get your matches")}
        </:message>
      </.empty_state>

      <%= if @show_details do %>
        <span id={"role-#{@role.id}"}>{@role.name}</span>
      <% else %>
        <span>No details</span>
      <% end %>
    </div>
  </Layouts.app>
  """
end

def localize(message), do: gettext(message)

def control_flow(value) do
  if value do
    :ok
  else
    try do
      throw(:error)
    catch
      :error -> :caught
    after
      :ok
    end
  end
end

alias Example.Module
import Example.Helpers
require Logger
use Example.Web

defexception message: "failed", retryable: false

def propagate(error, stacktrace) do
  raise(error)
  reraise(error, stacktrace)
  super()
end

def await_message do
  receive do
    message -> message
  after
    1_000 -> :timeout
  end
end

def quoted_list(value, values) do
  quote do
    [unquote(value), unquote_splicing(values)]
  end
end
