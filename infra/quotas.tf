# Existing enabled services are read only. Do not reset their live overrides.
data "google_project_service" "existing" {
  for_each = toset(["compute", "storage", "maps-backend", "places", "geocoding-backend", "solar"])
  project  = var.project_id
  service  = "${each.key}.googleapis.com"
}
