output "instance_id" {
  value = aws_instance.app.id
}

output "public_ip" {
  value = aws_eip.app.public_ip
}

output "app_url" {
  value = "https://${var.domain}"
}

output "admin_email" {
  value = var.admin_email
}

output "admin_password" {
  value = var.admin_password
}
