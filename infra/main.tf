# This project already serves another app. Inspect only, never import the VM.
variable "project_id" {
  type        = string
  description = "Google Cloud project to inspect."
}

variable "instance_name" {
  type        = string
  description = "Existing VM to inspect."
}

variable "zone" {
  type        = string
  description = "Zone of the existing VM."
}

provider "google" {
  project = var.project_id
}

data "google_compute_instance" "existing" {
  name = var.instance_name
  zone = var.zone

  lifecycle {
    postcondition {
      condition     = self.current_status == "RUNNING" && endswith(self.machine_type, "e2-micro")
      error_message = "The inspected host has changed. Repeat the workload and cost review."
    }
  }
}

# Recheck the actual boot disk without importing it or resizing it.
data "google_compute_disk" "existing_boot" {
  name = basename(data.google_compute_instance.existing.boot_disk[0].source)
  zone = data.google_compute_instance.existing.zone

  lifecycle {
    postcondition {
      condition     = self.size == 10 && endswith(self.type, "pd-standard")
      error_message = "The boot disk differs from the reviewed 10 GB standard disk. Check capacity and pricing."
    }
  }
}
