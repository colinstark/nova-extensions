// Symbol and highlight fixture. Excluded from `go build` / `go test` by the
// build tag below, matching the other files in this directory.
//go:build symbols

package syntax

import "fmt"

// Every type_spec shape the symbols query distinguishes, so a struct or
// interface matching both its specific rule and a catch-all shows up here as a
// duplicate name.
type Greeter interface {
	Greet(name string) string
}

type ConsoleGreeter struct {
	Prefix string
}

type Handler func(int) error

type Registry map[string]int

type IDs []int

type Count int

type Chan chan struct{}

type Ptr *ConsoleGreeter

type Qualified fmt.Stringer

// type_alias is a distinct node from type_spec and needs its own rule.
type Alias = ConsoleGreeter

// Grouped declarations put several specs under one type_declaration.
type (
	GroupedStruct struct{ X int }
	GroupedNamed  int
)

func (g ConsoleGreeter) Greet(name string) string {
	return g.Prefix + name
}

func Builtins(values []int) int {
	// Builtin calls must not also be captured as ordinary function calls.
	total := len(values) + cap(values)
	grown := append(values, total)
	buffer := make([]int, 0, len(grown))
	return len(buffer) + max(total, 1)
}

func Ordinary(values []int) int {
	return Builtins(values)
}

const Version = "1"

var Global int
