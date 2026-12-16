# On/off part of the trial environment (D-37): security group, EC2 and Elastic IP.
# `trial-up.sh` applies it and deploys; `trial-down.sh` destroys it. The database lives on the
# instance's volume, so destroying the stack removes the trial data (D-37: reloaded by trial:config).

terraform {
  required_version = ">= 1.6"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }
}

provider "aws" {
  region = local.region
  default_tags {
    tags = {
      Project   = "bbh"
      Stack     = "trial"
      ManagedBy = "terraform"
    }
  }
}

data "terraform_remote_state" "base" {
  backend = "local"
  config = {
    path = "${path.module}/../base/terraform.tfstate"
  }
}

locals {
  region           = data.terraform_remote_state.base.outputs.region
  instance_profile = data.terraform_remote_state.base.outputs.instance_profile
}

data "aws_vpc" "default" {
  default = true
}

# Ubuntu 24.04 LTS (spec 18 §5), latest Canonical image.
data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"]
  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }
}

resource "aws_security_group" "web" {
  name        = "bbh-web"
  description = "BadminBookingHub trial: HTTP and HTTPS only (no SSH; access is through SSM)"
  vpc_id      = data.aws_vpc.default.id

  ingress {
    description      = "HTTP (Lets Encrypt challenge and redirect)"
    from_port        = 80
    to_port          = 80
    protocol         = "tcp"
    cidr_blocks      = ["0.0.0.0/0"]
    ipv6_cidr_blocks = ["::/0"]
  }
  ingress {
    description      = "HTTPS"
    from_port        = 443
    to_port          = 443
    protocol         = "tcp"
    cidr_blocks      = ["0.0.0.0/0"]
    ipv6_cidr_blocks = ["::/0"]
  }
  egress {
    from_port        = 0
    to_port          = 0
    protocol         = "-1"
    cidr_blocks      = ["0.0.0.0/0"]
    ipv6_cidr_blocks = ["::/0"]
  }
}

resource "random_password" "postgres" {
  length  = 40
  special = false
}

# The address exists before the instance, so the bootstrap can wait until the instance uses it
# before it points DuckDNS at it and asks Let's Encrypt for the certificate.
resource "aws_eip" "app" {
  domain = "vpc"
  tags   = { Name = "bbh-trial" }
}

resource "aws_instance" "app" {
  ami                    = data.aws_ami.ubuntu.id
  instance_type          = var.instance_type
  iam_instance_profile   = local.instance_profile
  vpc_security_group_ids = [aws_security_group.web.id]

  metadata_options {
    http_endpoint = "enabled"
    http_tokens   = "required"
  }

  root_block_device {
    volume_type           = "gp3"
    volume_size           = var.volume_gb
    encrypted             = true
    delete_on_termination = true
  }

  user_data_replace_on_change = true
  user_data = templatefile("${path.module}/user-data.sh.tftpl", {
    eip               = aws_eip.app.public_ip
    domain            = var.domain
    duckdns_token     = var.duckdns_token
    certbot_email     = var.certbot_email
    postgres_password = random_password.postgres.result
    admin_full_name   = var.admin_full_name
    admin_phone       = var.admin_phone
    admin_email       = var.admin_email
    admin_password    = var.admin_password
    repo              = var.github_repo
    git_ref           = var.git_ref
  })

  tags = { Name = "bbh-trial" }

  lifecycle {
    ignore_changes = [ami]
  }
}

resource "aws_eip_association" "app" {
  instance_id   = aws_instance.app.id
  allocation_id = aws_eip.app.id
}
