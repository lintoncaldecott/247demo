variable "project_name" {
  description = "Name of the Neon project."
  type        = string
  default     = "247demo"
}

variable "region" {
  description = "Neon region. Changing it would replace the project, and its data."
  type        = string
  default     = "aws-eu-west-2"
}
