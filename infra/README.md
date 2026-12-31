# Infrastructure

Terraform owns the Neon project. Wrangler owns the Cloudflare Worker's code and settings (`wrangler.jsonc`).
Keeping them apart means the two tools never undo each other's changes.

The project existed before this configuration, so it is imported, not created:

```sh
export NEON_API_KEY=...   # from the Neon console; never write it to a file
terraform init
terraform import neon_project.demo <project-id>
terraform plan            # should report no changes
```

State is kept locally and is not committed, because it contains the database password.
For a team, the next step is remote state with locking and restricted access.
