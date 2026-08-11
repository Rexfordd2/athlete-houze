# Best Contact Path Rules

The resolver picks the **Best Available Contact Path** per organization — not every contact on file.

## Priority order (college)

1. Recruiting coordinator / named recruiting contact
2. Position coach matching athlete position
3. Director of football operations / player personnel
4. Head coach
5. Recruiting questionnaire or prospect form
6. Camps / tryout / registration form
7. Staff directory
8. General athletics contact (**fallback only**)

## High school

- Primary: public football head coach or athletics department page
- Fallback: athletic director / school athletics contact
- Do not contact minors or scrape athlete rosters

## Youth / flag

- Primary: league registration page, league organizer
- Fallback: official league contact form

## Semi-pro / pro / international

- Primary: tryout page, player personnel, GM / football operations
- Fallback: league or team contact page

## Output fields

- `best_contact_id`, `best_contact_path_type`, `best_contact_url`
- `verification_status`, `why_this_contact`, `warnings`, `next_action`

Fallback contacts are never ranked above a verified named football contact when one exists.
