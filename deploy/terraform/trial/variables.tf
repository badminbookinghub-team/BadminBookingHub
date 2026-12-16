variable "instance_type" {
  description = "c7i-flex.large: 2 vCPU and 4 GiB like PA3's t3.medium, allowed on the Free plan (D-34)."
  type        = string
  default     = "c7i-flex.large"
}

variable "volume_gb" {
  type    = number
  default = 30
}

variable "domain" {
  description = "Public name of the trial (D-34)."
  type        = string
  default     = "badminbookinghub.duckdns.org"
}

variable "duckdns_token" {
  description = "DuckDNS token for the domain. Set it in secrets.auto.tfvars (git-ignored), never in a committed file."
  type        = string
  sensitive   = true
}

variable "certbot_email" {
  description = "Email for Let's Encrypt expiry notices; empty registers without an email."
  type        = string
  default     = ""
}

variable "admin_full_name" {
  description = "First Admin created by trial-up.sh (create-admin, module 13): the PA4 Table 2.5-B Admin."
  type        = string
  default     = "Quản Trị Viên"
}

variable "admin_phone" {
  type    = string
  default = "0900000026"
}

variable "admin_email" {
  type    = string
  default = "admin@example.com"
}

variable "admin_password" {
  description = "PA4 Table 2.5-B test password, shared by every demo account (D-36)."
  type        = string
  default     = "abc12345"
}

variable "github_repo" {
  description = "Public repository the bootstrap downloads deploy/ from."
  type        = string
  default     = "badminbookinghub-team/BadminBookingHub"
}

variable "git_ref" {
  description = "Branch whose deploy/ folder bootstraps the host (the trial deploys from dev, D-34)."
  type        = string
  default     = "dev"
}
