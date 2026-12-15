output "region" {
  value = var.region
}

output "ecr_registry" {
  value = local.registry
}

output "deploy_role_arn" {
  value = aws_iam_role.deploy.arn
}

output "instance_profile" {
  value = aws_iam_instance_profile.ec2.name
}
