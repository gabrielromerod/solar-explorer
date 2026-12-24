variables {
  project_id    = "solar-example"
  instance_name = "example-host"
  zone          = "us-central1-c"
}

mock_provider "google" {
  mock_data "google_compute_instance" {
    defaults = {
      current_status = "RUNNING"
      machine_type   = "e2-micro"
      boot_disk      = [{ source = "test-boot" }]
    }
  }
  mock_data "google_compute_disk" {
    defaults = {
      size = 10
      type = "pd-standard"
    }
  }
}

run "existing_host" {
  command = plan
}

run "reject_changed_disk" {
  command = plan
  override_data {
    target = data.google_compute_disk.existing_boot
    values = { size = 30, type = "pd-standard" }
  }
  expect_failures = [data.google_compute_disk.existing_boot]
}
