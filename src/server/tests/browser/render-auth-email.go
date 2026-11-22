// This only renders local templates for the browser regression. It sends no mail.
package main

import (
	"encoding/json"
	"html/template"
	"os"
	"path/filepath"
)

func main() {
	var data map[string]string
	if err := json.NewDecoder(os.Stdin).Decode(&data); err != nil {
		panic(err)
	}
	t, err := template.New(filepath.Base(os.Args[1])).Option("missingkey=error").ParseFiles(os.Args[1])
	if err != nil {
		panic(err)
	}
	if err := t.Execute(os.Stdout, data); err != nil {
		panic(err)
	}
}
