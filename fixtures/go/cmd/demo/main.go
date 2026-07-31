package main

import "fmt"

type Greeter interface {
	Greet(name string) string
}

type ConsoleGreeter struct {
	Prefix string
}

func (g ConsoleGreeter) Greet(name string) string {
	return fmt.Sprintf("%s, %s", g.Prefix, name)
}

func main() {
	greeter := ConsoleGreeter{Prefix: "Hello"}
	fmt.Println(greeter.Greet("Nova"))
}
