// Run from the repository root: go run src/server/tests/render-event-confirmation.go
package main

import (
	"bytes"
	"fmt"
	"html/template"
	"os"
	"strings"
)

func main() {
	p, err := template.ParseFiles("supabase/templates/confirmation.html")
	if err != nil {
		panic(err)
	}
	render := func(key string) string {
		values := map[string]any{
			"SiteURL":    "https://live.dream.inc",
			"RedirectTo": "https://live.dream.inc/auth/callback?next=%2Fonboard",
			"TokenHash":  "fixture-hash",
			"Email":      "invite@isolated.invalid",
			"Token":      "123456",
			"Data":       map[string]string{"invite_event_key": key},
		}
		var body bytes.Buffer
		if err := p.Execute(&body, values); err != nil {
			panic(err)
		}
		html := body.String()
		for _, expected := range []string{"/auth/callback?next=", "#flow=signup", "token_hash=fixture-hash", "123456"} {
			if !strings.Contains(html, expected) || strings.Contains(html, "/auth/v1/verify") {
				panic("Scanner-safe callback or code missing")
			}
		}
		return html
	}
	branded := render("fixture-supper")
	if !strings.Contains(branded, `src="https://live.dream.inc/api/event-logo?invite=fixture-supper"`) {
		panic("Event mark missing")
	}
	if strings.Contains(render(""), "/api/event-logo") {
		panic("Organizer confirmation should be unchanged")
	}
	if strings.Contains(render(`" onerror="bad"`), `onerror="bad"`) {
		panic("Event key was not safely escaped")
	}
	if err = os.MkdirAll("generated-artifacts/batch-7", 0755); err != nil {
		panic(err)
	}
	if err = os.WriteFile("generated-artifacts/batch-7/confirmation-event-branding.html", []byte(branded), 0644); err != nil {
		panic(err)
	}
	fmt.Println("PASS: event confirmation mark, unchanged organizer confirmation, scanner-safe link and code")
}
