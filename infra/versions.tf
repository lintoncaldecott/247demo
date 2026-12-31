terraform {
  required_version = ">= 1.5"

  required_providers {
    neon = {
      source  = "kislerdm/neon"
      version = "0.18.0"
    }
  }
}

# Reads its key from the NEON_API_KEY environment variable. Never put the key in a file.
provider "neon" {}
