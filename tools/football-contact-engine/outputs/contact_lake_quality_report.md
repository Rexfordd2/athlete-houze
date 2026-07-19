# Contact Lake Quality Report (RC-7B)

## Deduplication

- Starting rows: **737**
- Deduped rows: **682**
- Duplicates removed: **55**

## Quality summary

- Athlete-ready rows: **725**
- Rows with quality issues: **448**

## Top quality issues

- fallback_label_check: **381**
- missing_contact_priority: **67**
- fictional_or_sample_row: **2**
- excluded_from_athlete_ready: **2**

## Deduplication keys used

- organization_name + contact_name + title + email
- organization_name + source_url + contact_path_type + contact_name + title
- organization_id + contact_form_url
- normalized email
- normalized staff_profile_url

Distinct contacts with same school but different roles are preserved.
