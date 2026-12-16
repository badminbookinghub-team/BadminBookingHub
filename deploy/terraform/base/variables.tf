variable "region" {
  description = "AWS region of the trial environment (D-34)."
  type        = string
  default     = "ap-southeast-1"
}

variable "github_oidc_subject" {
  description = "OIDC `sub` allowed to assume the deploy role: the GitHub environment `production` of this repository (immutable subject)."
  type        = string
  default     = "repo:badminbookinghub-team@342774796/BadminBookingHub@1417216217:environment:production"
}
