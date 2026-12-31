# The project resource also covers its default branch, database, role and compute.
resource "neon_project" "demo" {
  name      = var.project_name
  region_id = var.region

  branch {
    name = "production"
  }

  # The live site's data is in here, so a plan that would delete it must fail.
  lifecycle {
    prevent_destroy = true
  }
}
