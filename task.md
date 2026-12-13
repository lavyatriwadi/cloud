# BridgeOps — Hybrid Cloud Deployment Management Platform

> **Purpose:** Build a working, expandable prototype in 2 days. This file is the implementation specification and task checklist for any coding AI or developer taking over the project.
>
> **Important:** Implement real integrations where credentials and infrastructure are available. Never label a simulated/local deployment as an AWS or VirtualBox deployment. Document any integration that could not be tested because credentials or infrastructure were unavailable.

---

## 0. Project decision and scope

### 0.1 What we are building

Build a web-based **Hybrid Cloud Deployment Management Platform**. A user submits a Git repository and selects where to deploy it. The platform sends a parameterised job to Jenkins, which checks out the code, tests it, builds a Docker image and deploys it to the selected target. The dashboard shows pipeline/deployment status and lets the user manage firewall rules.

The platform is a small educational version of a Cloud Management / Cloud Orchestration Platform. It is **not** a replacement for AWS, Jenkins, Docker or VirtualBox; it connects and coordinates them from one dashboard.

### 0.2 Selected providers and deployment targets

To make the 2-day deadline achievable, implement these targets:

| User choice | Actual target | Required implementation |
|---|---|---|
| Public cloud | AWS EC2 | Deploy a Docker container to an existing, reachable EC2 Linux instance over SSH. Manage the selected EC2 Security Group's inbound rules through AWS APIs. |
| Private cloud | One Ubuntu VM managed by Oracle VirtualBox | Confirm/start a pre-created VirtualBox VM using `VBoxManage`; deploy a Docker container into the Ubuntu guest over SSH. |
| Hybrid | AWS EC2 + VirtualBox VM | Run the same versioned Docker image on both targets in one Jenkins run. |
| Serverless | AWS Lambda | Deploy a small Python Lambda ZIP package to an existing Lambda function. Use this as an additional AWS deployment path. |

**Only one public cloud provider: AWS. Only one hypervisor: VirtualBox.** Do not spend the first two days adding Azure, GCP, Oracle Cloud, VMware, Hyper-V, KVM or multi-hypervisor support. Design the code with provider/target adapters so these can be added later. For the 2-day prototype, use an **already-created EC2 instance, an already-created Lambda function and an already-created VirtualBox Ubuntu VM**. The platform deploys applications to these configured resources; it does not attempt to build a complete AWS account/VPC/VM provisioning product from scratch. Infrastructure provisioning can be added later with Terraform.

### 0.3 Public, private and hybrid meaning

- **Public:** application is deployed to the configured AWS EC2 target and the user can reach it through its public address, subject to its Security Group rules.
- **Private:** application is deployed to the configured VirtualBox Ubuntu guest and is reachable only through the private/local network configured by the operator.
- **Hybrid:** the same image/version is deployed to both EC2 and the VirtualBox guest.
- **Lambda:** separate serverless deployment type; it is not a VM and does not use the Docker-to-EC2 deployment procedure.

Do not treat a dropdown selection as proof of deployment. Report success only after the target deployment command succeeds and a health check (where applicable) passes.

### 0.4 Mandatory technology choices

- Frontend: React + Vite (JavaScript or TypeScript; choose one and keep it consistent).
- Backend: Python + FastAPI.
- Database: SQLite for the 2-day MVP; use SQLAlchemy models and migrations or a simple `create_all` bootstrap so PostgreSQL can be added later.
- CI/CD: Jenkins Pipeline (`Jenkinsfile`). **Do not use GitHub Actions.**
- Packaging/runtime: Docker.
- Cloud: AWS EC2, AWS Lambda, AWS Security Groups via `boto3` / AWS CLI.
- Private hypervisor: VirtualBox (`VBoxManage`) with one pre-created Ubuntu Server VM.
- Remote deployment: SSH, preferably using the Jenkins SSH Agent plugin or securely configured SSH credentials.
- Tests: `pytest` for backend and sample app; frontend build/lint checks.

Terraform, Kubernetes, Ansible, PostgreSQL, Azure, GCP, Oracle Cloud and additional hypervisors are extension options, not blockers for the 2-day MVP. Do not add them unless the core acceptance criteria already pass. Docker is sufficient for the first working prototype; Kubernetes is not required just because it is permitted.

### Recommended development environment

For the shortest path, use one Linux environment for Jenkins and Docker (Ubuntu or Ubuntu under WSL2). Jenkins must be able to run `git`, `docker build`, `docker save`, `ssh` and `scp`, and must be able to reach both the EC2 instance and the VirtualBox guest. The FastAPI backend must be able to reach the Jenkins HTTP API. On Windows, VirtualBox runs on the Windows host while the Ubuntu guest uses bridged or host-only networking; document the actual IP and port reachability. Avoid spending the deadline debugging a complicated Jenkins-in-Docker/Docker-in-Docker setup if native Jenkins in Ubuntu/WSL2 is available.

---

## 1. Expected final demo

The final demonstration must follow this exact flow:

1. Open the BridgeOps React dashboard.
2. Enter a project name, Git repository URL and branch. Use the supplied sample application repository if no separate app repository is available.
3. Select **Public**, **Private**, **Hybrid**, or **Lambda** deployment.
4. For Public, choose the configured AWS EC2 target. For Private, choose the configured VirtualBox Ubuntu target. For Hybrid, choose both.
5. Review the target and security configuration. Submit the deployment.
6. FastAPI validates the request, stores a deployment record and triggers the Jenkins Pipeline with user-selected parameters.
7. Jenkins checks out the repository, runs tests, builds a Docker image and deploys to the selected target(s). For Lambda, Jenkins packages the Python function and updates the configured Lambda function.
8. The dashboard displays the live pipeline state, build log link, deployment result, target address (if applicable), image tag and timestamps.
9. Open the deployed sample app in a browser (public EC2) or from the private network (VirtualBox). Invoke the Lambda function using the AWS Console or AWS CLI and show its response.
10. Open the Security page, add or edit an allowed inbound rule, apply it to the configured target and show the resulting AWS Security Group / UFW rule. Demonstrate that unsafe SSH exposure is blocked.

### Required visible pages

- **Overview:** counts/status of recent deployments and connected target health.
- **New Deployment:** repository, branch, deployment mode, target and deploy button.
- **Deployments:** deployment history, target, status, timestamps and details/log link.
- **Security Rules:** list/add/edit/delete rules and an Apply action.
- **Infrastructure / Settings:** configured target health and setup status. Never show secret values.

A polished interface is useful, but working backend integrations and a successful deployment are the priority.

---

## 2. System architecture

```text
                Browser
                   |
             React + Vite UI
                   |
              FastAPI API
              /    |     \
          SQLite  AWS    VirtualBox adapter
                  SDK       |
                   |     VBoxManage (host)
             Jenkins API    |
                   |     Ubuntu guest (SSH)
             Jenkins Pipeline
                   |
          Checkout -> Test -> Docker build
                   |
            Deployment target router
              /        |         \
          AWS EC2   VirtualBox VM   AWS Lambda
          SSH +     SSH + Docker   ZIP + Lambda API
          Docker
              \
        status callback to FastAPI
```

### Key design rules

1. The React app must never access AWS credentials, Jenkins credentials, SSH private keys or VM passwords.
2. FastAPI is the control plane: validates requests, writes records, checks configuration and triggers Jenkins.
3. Jenkins is the CI/CD execution engine. The backend must not silently run the whole build/deploy pipeline itself.
4. Use a **target adapter** interface, e.g. `EC2Target`, `VirtualBoxTarget`, `LambdaTarget`. The API and UI should not be full of provider-specific conditionals.
5. Store configuration/secrets in backend environment variables or Jenkins Credentials. Commit only `.env.example` with placeholder values.
6. Do not execute arbitrary shell commands submitted by users. Validate target IDs, ports, protocols, source CIDRs and deployment modes against allowlists.
7. Use a deployment ID to connect the UI, database record, Jenkins build and callback events.
8. Use clear statuses: `queued`, `running`, `success`, `failed`, `cancelled`. Record error messages without leaking credentials.
9. Do not claim that VirtualBox creates a public cloud. It is the private/local virtualisation target in this prototype.
10. Do not expose the Jenkins web interface or Docker daemon publicly.

---

## 3. Suggested repository structure

Create or adapt the repository to this structure. Keep the structure simple; do not over-engineer it.

```text
bridgeops/
├── README.md
├── task.md
├── .gitignore
├── .env.example
├── docker-compose.yml                 # optional local Jenkins helper
├── frontend/
│   ├── package.json
│   ├── index.html
│   └── src/
│       ├── api/client.js
│       ├── components/
│       ├── pages/
│       │   ├── Overview.jsx
│       │   ├── NewDeployment.jsx
│       │   ├── Deployments.jsx
│       │   ├── SecurityRules.jsx
│       │   └── Settings.jsx
│       ├── App.jsx
│       └── main.jsx
├── backend/
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── models.py
│   │   ├── schemas.py
│   │   ├── routers/
│   │   │   ├── health.py
│   │   │   ├── deployments.py
│   │   │   ├── targets.py
│   │   │   └── security.py
│   │   ├── services/
│   │   │   ├── jenkins_service.py
│   │   │   ├── deployment_service.py
│   │   │   └── security_service.py
│   │   └── adapters/
│   │       ├── base.py
│   │       ├── aws_ec2.py
│   │       ├── virtualbox.py
│   │       └── aws_lambda.py
│   └── tests/
├── jenkins/
│   └── Jenkinsfile
├── sample-app/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── app.py
│   └── tests/
└── sample-lambda/
    └── lambda_function.py
```

If the project already has an established structure, preserve it and map these responsibilities into the existing folders rather than rewriting the whole repository.

---

# 4. Implementation tasks

Every task below has smaller steps. Complete tasks in order. Keep the application runnable after each task. Mark checklist items as completed only after testing them.

## TASK 1 — Inspect repository and establish the development environment

**Goal:** Understand the existing codebase and make a repeatable local setup.

- [ ] 1.1 Inspect the complete existing repository before changing files.
- [ ] 1.2 Identify existing frontend/backend code, package managers, ports, environment files and run commands.
- [ ] 1.3 Do not delete or replace existing working features without explaining why.
- [ ] 1.4 Create the folders required by the architecture, adapting to the existing structure.
- [ ] 1.5 Add `.gitignore` entries for `.env`, private keys, AWS credentials, build output, virtual environments, SQLite database files, logs and `node_modules`.
- [ ] 1.6 Create `.env.example` with names and harmless placeholder values only.
- [ ] 1.7 Add a README with setup prerequisites and commands as they become known.
- [ ] 1.8 Confirm frontend and backend can start locally before integration work.

**Done when:** a developer can clone the repository, follow the README and start the UI/API without needing any real cloud credentials.

## TASK 2 — Build the sample application that will be deployed

**Goal:** Have a tiny, reliable application that proves a real deployment works.

- [ ] 2.1 Create `sample-app/` as a small Python Flask or FastAPI application. Prefer Flask for a very small standalone demo; do not add unnecessary features.
- [ ] 2.2 Add `GET /` returning a small HTML page or JSON with the app name, release version and deployment environment.
- [ ] 2.3 Add `GET /health` returning HTTP 200 and `{"status":"ok"}`.
- [ ] 2.4 Read the release/version and environment from environment variables, with safe defaults.
- [ ] 2.5 Add a Dockerfile that installs pinned dependencies and starts the app on `0.0.0.0:8000`.
- [ ] 2.6 Add a `.dockerignore`.
- [ ] 2.7 Add at least one automated test for `/health`.
- [ ] 2.8 Build and run the container locally; verify `http://localhost:8000/health` returns 200.
- [ ] 2.9 Use a deterministic image tag containing the short Git commit SHA or deployment ID; do not use only `latest`.

**Done when:** the sample application builds into a Docker image, starts locally and passes its health check.

## TASK 3 — Build FastAPI backend and database

**Goal:** Provide a stable API for the frontend, Jenkins and infrastructure adapters.

- [ ] 3.1 Create a FastAPI application with CORS restricted to the frontend development URL.
- [ ] 3.2 Add `GET /api/health` returning API and database health.
- [ ] 3.3 Configure SQLite through an environment variable such as `DATABASE_URL=sqlite:///./bridgeops.db`.
- [ ] 3.4 Use SQLAlchemy models. Create a deployment table with at least:
  - `id` (UUID or string primary key)
  - `project_name`, `repository_url`, `branch`
  - `deployment_mode` (`public`, `private`, `hybrid`, `lambda`)
  - `target` (`aws_ec2`, `virtualbox`, `both`, `aws_lambda`)
  - `status`, `jenkins_queue_id`, `jenkins_build_number`, `image_tag`
  - `target_result` (JSON/text), `error_message`, `created_at`, `updated_at`, `completed_at`
- [ ] 3.5 Create a security rule table with: `id`, `target`, `name`, `protocol`, `port`, `source_cidr`, `description`, `enabled`, `created_at`, `updated_at`.
- [ ] 3.6 Define Pydantic request/response schemas. Validate enum values and port range `1..65535`.
- [ ] 3.7 Add useful HTTP errors and structured logging. Do not return stack traces to the browser.
- [ ] 3.8 Add tests for health, schema validation and deployment record creation.

**Required API endpoints:**

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | API/database health |
| GET | `/api/config` | Return non-secret configuration/readiness flags |
| GET | `/api/targets` | List targets and configured/connected status |
| GET | `/api/deployments` | List deployment history |
| POST | `/api/deployments` | Validate and create a deployment record |
| GET | `/api/deployments/{deployment_id}` | Read a deployment and target results |
| POST | `/api/deployments/{deployment_id}/trigger` | Trigger the Jenkins job |
| GET | `/api/security/rules` | List security rules |
| POST | `/api/security/rules` | Create a rule |
| PUT | `/api/security/rules/{rule_id}` | Edit a rule |
| DELETE | `/api/security/rules/{rule_id}` | Delete a rule |
| POST | `/api/security/rules/{rule_id}/apply` | Apply a saved rule to its configured target |
| POST | `/api/internal/deployments/{deployment_id}/events` | Receive authenticated Jenkins status callbacks |

**Done when:** API documentation appears at `/docs`, data persists after restart, and backend tests pass.

## TASK 4 — Build the React dashboard

**Goal:** A user can configure deployments and view real deployment/security information.

- [ ] 4.1 Create a responsive layout with sidebar/top navigation and pages: Overview, New Deployment, Deployments, Security Rules and Settings.
- [ ] 4.2 Create one API client module. Do not scatter raw `fetch` calls through all components.
- [ ] 4.3 Overview page: show API readiness, configured target status, deployment counts and recent deployments from the API.
- [ ] 4.4 New Deployment form: project name, Git repository URL, branch, deployment mode and target.
- [ ] 4.5 Offer only valid combinations:
  - Public -> AWS EC2
  - Private -> VirtualBox
  - Hybrid -> both AWS EC2 and VirtualBox
  - Lambda -> AWS Lambda
- [ ] 4.6 Validate required fields and show clear validation/API errors.
- [ ] 4.7 On submit, create a deployment then trigger Jenkins. Prevent duplicate clicks while a request is running.
- [ ] 4.8 Deployments page: show status, mode, target, project, creation time, image tag and result/error. Add a details view.
- [ ] 4.9 Poll the deployment detail endpoint every 3–5 seconds while status is `queued` or `running`; stop polling at a terminal state.
- [ ] 4.10 Add a link to the Jenkins build page when the backend returns a safe build URL.
- [ ] 4.11 Security Rules page: list, add, edit and delete rules; separate saving a rule from applying it to infrastructure.
- [ ] 4.12 Settings page: show whether AWS, Jenkins and VirtualBox are configured without displaying credentials or private key material.
- [ ] 4.13 Add loading, empty, success and failure states. No fake hard-coded deployment success data in the live UI.
- [ ] 4.14 Add frontend build/lint checks and fix errors.

**Done when:** the UI uses real API data and a user can create a deployment request and manage saved rules.

## TASK 5 — Integrate Jenkins CI/CD with user-selected deployment mode

**Goal:** The backend triggers Jenkins and Jenkins executes the pipeline based on user input.

### Jenkins setup

- [ ] 5.1 Provide a Jenkins setup section in README. Use Jenkins LTS.
- [ ] 5.2 Create a Jenkins Pipeline job named `bridgeops-deploy` connected to this repository and the `jenkins/Jenkinsfile` path.
- [ ] 5.3 Install/configure only required plugins, such as Pipeline, Git and SSH Agent (if using SSH Agent credentials).
- [ ] 5.4 Create Jenkins credentials using the Jenkins Credentials store. Suggested IDs: `aws-ec2-ssh-key`, `private-vm-ssh-key`, and any registry credentials if a registry is used. Do not put private keys in source code.
- [ ] 5.5 Create a Jenkins API user/token for FastAPI to trigger the job. Restrict its permissions to the required job.
- [ ] 5.6 Configure Jenkins environment variables/credentials for AWS and callback authentication as required.

### Jenkinsfile

- [ ] 5.7 Add Pipeline parameters: `DEPLOYMENT_ID`, `REPOSITORY_URL`, `BRANCH`, `DEPLOYMENT_MODE`, `DEPLOYMENT_TARGET`, and `IMAGE_TAG`.
- [ ] 5.8 Validate the parameters again inside Jenkins. Reject unsupported modes/targets.
- [ ] 5.9 Stage 1: checkout the requested repository/branch. For the prototype, restrict repository URLs to trusted repositories or an allowlist; do not allow Jenkins to fetch arbitrary internal URLs.
- [ ] 5.10 Stage 2: run tests. Fail the pipeline if tests fail.
- [ ] 5.11 Stage 3: build the Docker image and tag it with `IMAGE_TAG`.
- [ ] 5.12 Stage 4: deploy according to the selected target (Tasks 6–8).
- [ ] 5.13 Stage 5: run target health checks and report each target result.
- [ ] 5.14 Use `post { success { ... } failure { ... } always { ... } }` to send final status and error details to FastAPI.
- [ ] 5.15 Add a shared callback helper or simple `curl` calls to `POST /api/internal/deployments/{id}/events`. Authenticate with a long random callback token stored in Jenkins and FastAPI environment variables. Never put the token in a browser response.
- [ ] 5.16 FastAPI Jenkins service must call Jenkins `buildWithParameters` using HTTP Basic authentication with the API token and crumb handling if Jenkins requires it. Save the queue/build reference and return promptly.
- [ ] 5.17 Do not block the API request while the entire pipeline runs.
- [ ] 5.18 Show the Jenkins build URL and live status in the UI.

**Important restrictions:** No GitHub Actions. Jenkins must be the CI/CD system. Do not replace this with a platform that deploys directly for you (e.g. Firebase or Vercel).

**Done when:** clicking Deploy in the UI starts a real Jenkins build; a failed build is shown as failed, and a successful build updates the database/UI through callbacks.

## TASK 6 — AWS EC2 public deployment

**Goal:** Deploy the sample Docker application to an existing AWS EC2 Linux instance.

### AWS prerequisites (operator setup)

- [ ] 6.1 Create/select an AWS account and one region.
- [ ] 6.2 Launch one small Ubuntu or Amazon Linux EC2 instance for the demo. Install Docker and ensure the instance is reachable over SSH.
- [ ] 6.3 Create/select an EC2 Security Group. Allow inbound TCP 80 (or the app port chosen) from the intended audience. Allow TCP 22 only from the operator's trusted public IP `/32`; never open SSH to `0.0.0.0/0`.
- [ ] 6.4 Prepare an SSH key pair and install the public key on the instance. Add the private key to Jenkins Credentials, not to Git.
- [ ] 6.5 Create an AWS IAM identity/user/role with least-privilege permissions for describing the chosen instance/security group and authorizing/revoking only the selected Security Group ingress rules. Avoid AdministratorAccess.
- [ ] 6.6 Configure AWS credentials for FastAPI (for Security Group changes) and Jenkins (only if the pipeline needs AWS CLI/API access). Prefer IAM roles when hosted on AWS; otherwise use a dedicated limited-scope access key stored outside source control.
- [ ] 6.7 Add `.env.example` variables: `AWS_REGION`, `AWS_EC2_INSTANCE_ID`, `AWS_EC2_HOST`, `AWS_EC2_SSH_USER`, `AWS_SECURITY_GROUP_ID`, `AWS_SSH_CREDENTIAL_ID` (credential ID is not a secret).

### Integration steps

- [ ] 6.8 Implement `EC2Target` adapter. It should verify configuration and call AWS APIs to describe the configured instance and Security Group.
- [ ] 6.9 Validate the instance is in a usable state and the SSH host/user are configured before triggering a deployment.
- [ ] 6.10 In Jenkins, use the `aws-ec2-ssh-key` credential to connect to the configured EC2 host.
- [ ] 6.11 Transfer the built image to EC2 without requiring a public image registry: `docker save` the tagged image, compress it, copy it over SSH/SCP, and `docker load` it remotely. (A secured registry such as ECR can be a later enhancement.)
- [ ] 6.12 Stop/remove the previous container with a stable name, then run the new container with a restart policy and the required port mapping.
- [ ] 6.13 Use a safe remote deployment script stored in the repository or installed on the target. Do not interpolate untrusted user strings into shell commands.
- [ ] 6.14 Run `curl` against the target `/health` endpoint. Only mark deployment successful if it returns HTTP 200.
- [ ] 6.15 Return the EC2 public DNS/IP and application port as deployment result data.
- [ ] 6.16 Add backend target health information to `/api/targets` and the Overview page.

**Done when:** a real Jenkins run deploys the sample container to EC2 and the public endpoint returns the expected health response.

## TASK 7 — Private deployment using VirtualBox + Ubuntu VM

**Goal:** Use one VirtualBox-managed Ubuntu VM as the private deployment target.

### Private VM prerequisites (operator setup)

- [ ] 7.1 Install Oracle VirtualBox on the development host.
- [ ] 7.2 Create one Ubuntu Server VM (or use an existing Ubuntu VM). Allocate enough RAM/disk for Ubuntu and Docker.
- [ ] 7.3 Configure host-only or bridged networking so the host/Jenkins can reach the guest over SSH. Record the guest IP address.
- [ ] 7.4 Install and enable SSH in the Ubuntu guest.
- [ ] 7.5 Install Docker in the guest and verify the SSH user can run Docker (e.g. via the `docker` group, followed by a new login session).
- [ ] 7.6 Configure SSH key authentication. Add the private key to Jenkins Credentials under `private-vm-ssh-key`.
- [ ] 7.7 Configure `VBOXMANAGE_PATH`, `VIRTUALBOX_VM_NAME`, `PRIVATE_VM_HOST`, `PRIVATE_VM_SSH_USER` and `PRIVATE_VM_SSH_CREDENTIAL_ID` in the backend/Jenkins environment as appropriate.
- [ ] 7.8 Document host OS-specific `VBoxManage` path examples, but do not assume the path. On Windows it is commonly under the VirtualBox installation directory; on Linux it is usually on `PATH`.

### Integration steps

- [ ] 7.9 Implement `VirtualBoxTarget` adapter. Run only allowlisted `VBoxManage` operations using an argument list (never `shell=True` with user input).
- [ ] 7.10 Add target status check using `VBoxManage showvminfo` or `VBoxManage list runningvms`.
- [ ] 7.11 If the configured VM is powered off, optionally start that configured VM with `VBoxManage startvm ... --type headless`; do not accept arbitrary VM names from a public request.
- [ ] 7.12 Wait for SSH readiness with a bounded timeout and clear error handling.
- [ ] 7.13 Jenkins deploys the same Docker image to the Ubuntu guest using the SSH credential and the same save/copy/load/run pattern as EC2.
- [ ] 7.14 Use a private/local port mapping appropriate to the VM network. Do not expose the private VM application to the public internet by default.
- [ ] 7.15 Run the `/health` check from a machine that can access the private guest.
- [ ] 7.16 Return VM name, guest IP, container name and health result.
- [ ] 7.17 Display the Private VirtualBox target as Connected/Unavailable in the UI.

**Done when:** a real Jenkins run deploys the sample container to the VirtualBox Ubuntu VM and its private endpoint returns HTTP 200.

## TASK 8 — Hybrid deployment to both targets

**Goal:** One user action deploys the same image version to EC2 and the private VM.

- [ ] 8.1 Accept `deployment_mode=hybrid` and `deployment_target=both`.
- [ ] 8.2 Build the Docker image only once in Jenkins.
- [ ] 8.3 Deploy the exact same image tag to EC2 and VirtualBox.
- [ ] 8.4 Track each target result independently, e.g. `aws_ec2: success`, `virtualbox: failed`.
- [ ] 8.5 Mark the overall deployment successful only when both required targets pass; otherwise mark it failed/partially_failed and preserve per-target detail.
- [ ] 8.6 Show both target addresses and health statuses in the deployment detail view.

**Done when:** one Hybrid deployment triggers one Jenkins build and the same image/version is running on both targets.

## TASK 9 — AWS Lambda serverless deployment

**Goal:** Provide a separate serverless route to demonstrate AWS Lambda without pretending Lambda is a VM/container host.

### AWS prerequisites

- [ ] 9.1 Create one Python Lambda function in the selected AWS region (for example `bridgeops-demo-function`) using a currently supported Python runtime available in the region.
- [ ] 9.2 Give the deployment identity least-privilege permission to update code and read function configuration for this function only.
- [ ] 9.3 Set `AWS_LAMBDA_FUNCTION_NAME` and `AWS_REGION` in the protected backend/Jenkins configuration.

### Implementation steps

- [ ] 9.4 Create `sample-lambda/lambda_function.py` with a `lambda_handler(event, context)` function returning a JSON response containing `statusCode` and a small body.
- [ ] 9.5 Add a small unit test for the handler.
- [ ] 9.6 Add a Jenkins branch/stage for `deployment_target=aws_lambda` that packages the function ZIP and dependencies (if any).
- [ ] 9.7 Use the AWS SDK/CLI from Jenkins to call `update-function-code` on the configured function.
- [ ] 9.8 Wait for the Lambda update to complete (e.g. poll function update status with a timeout).
- [ ] 9.9 Store the Lambda function name, last update status and invocation instructions in deployment result data.
- [ ] 9.10 Document how to test the function through AWS Console or AWS CLI with a sample JSON event.
- [ ] 9.11 Do not claim the Lambda deployment is publicly accessible unless a Function URL or API Gateway is separately configured.

**Done when:** a Jenkins Lambda deployment updates the configured function, and invoking it returns the expected response.

---

## TASK 10 — Editable firewall/security rules

**Goal:** Let the user save, edit, delete and apply a small, safe set of inbound firewall rules.

### Rule model and UI

- [ ] 10.1 Provide fields: target (`aws_ec2` or `virtualbox`), name/description, protocol (`tcp`/`udp`), port, source CIDR and enabled flag.
- [ ] 10.2 List current saved rules with Edit, Delete and Apply actions.
- [ ] 10.3 Clearly distinguish a saved rule in BridgeOps from a rule actually applied to infrastructure.
- [ ] 10.4 Validate CIDRs with Python `ipaddress`; validate ports `1..65535`; allow only TCP/UDP for MVP.
- [ ] 10.5 Enforce safe SSH policy: never allow TCP 22 from `0.0.0.0/0` or `::/0`. Require a specific trusted source CIDR for SSH.
- [ ] 10.6 Use an explicit confirmation before applying a rule that broadens public access.
- [ ] 10.7 Record application result, time, target and error message in an audit log/table or deployment event.

### AWS rule application

- [ ] 10.8 Use `boto3` EC2 Security Group APIs to add/remove only rules in the configured Security Group.
- [ ] 10.9 Before creating an ingress permission, check whether an equivalent permission already exists to avoid duplicate-rule errors.
- [ ] 10.10 For edits, revoke the old exact permission and authorise the new validated permission; handle AWS duplicate/not-found responses safely.
- [ ] 10.11 Never allow the user to choose an arbitrary AWS account, region or Security Group ID from an unauthenticated request; use server-side configured target IDs for this prototype.

### Private Ubuntu UFW rule application

- [ ] 10.12 Confirm UFW is installed/enabled in the guest, or provide clearly documented manual setup steps.
- [ ] 10.13 Apply only validated commands such as `ufw allow from <validated-cidr> to any port <validated-port> proto <tcp|udp>` using a safely constructed argument list/SSH command.
- [ ] 10.14 Do not flush/reset the complete firewall during ordinary rule edits.
- [ ] 10.15 For rule deletion, remove only the matching rule; if exact deletion cannot be guaranteed, fail safely and explain the manual step.
- [ ] 10.16 Keep SSH access from the configured administrator IP while applying rules, to avoid locking out the deployment host.

**Done when:** the UI can create/edit/delete a rule and the Apply action changes the real configured AWS Security Group or UFW rules; results are visible in the UI.

## TASK 11 — Security, error handling and reliability

- [ ] 11.1 No secrets in frontend bundles, Git, logs, error messages or API responses.
- [ ] 11.2 Use `.env` only on the backend/local runtime and Jenkins Credentials for pipeline secrets.
- [ ] 11.3 Add `.env` and key-file patterns to `.gitignore`; check `git status` before commits.
- [ ] 11.4 Use least-privilege AWS permissions scoped to the intended instance, Security Group and Lambda function.
- [ ] 11.5 Never allow public SSH ingress (`0.0.0.0/0`).
- [ ] 11.6 Validate repository URL and branch; optionally allowlist repositories during demo. Prevent local-file, file:// and internal metadata/localhost URL abuse.
- [ ] 11.7 Restrict target IDs/hostnames to server-side configuration; do not create an unrestricted SSH proxy or arbitrary command executor.
- [ ] 11.8 Authenticate Jenkins callbacks with a high-entropy secret and compare securely. Add request size/timeouts.
- [ ] 11.9 Configure timeouts for AWS, SSH, VirtualBox commands and health checks.
- [ ] 11.10 Make retry behaviour explicit; do not accidentally deploy the same build multiple times on page refresh.
- [ ] 11.11 Sanitize logs before returning them to the UI.
- [ ] 11.12 Show actionable errors when AWS credentials, Jenkins, VirtualBox, SSH, Docker or a target is unavailable.

**Done when:** secrets are not exposed, unsafe firewall rules are blocked, and unavailable integrations fail clearly rather than showing false success.

## TASK 12 — End-to-end testing and demo readiness

- [ ] 12.1 Backend unit tests pass.
- [ ] 12.2 Frontend production build passes.
- [ ] 12.3 Sample app Docker build and local health test pass.
- [ ] 12.4 Jenkins can be triggered from the UI and sends authenticated callbacks.
- [ ] 12.5 Public EC2 deployment succeeds and the health endpoint returns HTTP 200.
- [ ] 12.6 Private VirtualBox deployment succeeds and the guest health endpoint returns HTTP 200.
- [ ] 12.7 Hybrid deployment runs the same tag on both targets.
- [ ] 12.8 Lambda code update and test invocation succeed.
- [ ] 12.9 AWS Security Group rule add/edit/remove works.
- [ ] 12.10 UFW rule add/edit/remove works, or any unsupported operation is clearly reported as not supported rather than falsely marked successful.
- [ ] 12.11 Test failure paths: invalid repo, missing credentials, stopped VM, unreachable EC2, test failure, Docker build failure and blocked unsafe SSH rule.
- [ ] 12.12 Remove placeholder/hard-coded success data from production UI paths.
- [ ] 12.13 Add screenshots of the working dashboard and successful deployment/pipeline for the project report.
- [ ] 12.14 Update README with architecture, prerequisites, setup, environment variables, run commands, demo sequence, limitations and next steps.

**Final done condition:** the project can be started from documented instructions and at least one real cloud deployment and one real private VM deployment can be demonstrated. Hybrid and Lambda are included if their integrations are configured and pass their tests. Never state a test passed if it was not run.

---

# 5. Environment variable template

Create `.env.example` using placeholders only. Adjust names to match the code, but keep a single documented source of truth.

```dotenv
# Backend
APP_ENV=development
API_HOST=0.0.0.0
API_PORT=8000
DATABASE_URL=sqlite:///./bridgeops.db
FRONTEND_ORIGIN=http://localhost:5173

# Jenkins
JENKINS_URL=http://localhost:8080
JENKINS_JOB=bridgeops-deploy
JENKINS_USER=bridgeops-api-user
JENKINS_API_TOKEN=replace_me
JENKINS_CALLBACK_TOKEN=replace_with_long_random_secret
BACKEND_CALLBACK_URL=http://host.docker.internal:8000

# AWS - use a dedicated least-privilege identity; do not commit credentials
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_EC2_INSTANCE_ID=
AWS_EC2_HOST=
AWS_EC2_SSH_USER=ubuntu
AWS_SECURITY_GROUP_ID=
AWS_LAMBDA_FUNCTION_NAME=bridgeops-demo-function

# Private VirtualBox VM
VBOXMANAGE_PATH=
VIRTUALBOX_VM_NAME=BridgeOps-Ubuntu
PRIVATE_VM_HOST=
PRIVATE_VM_SSH_USER=bridgeops

# Credentials are stored in Jenkins Credentials, not here.
AWS_EC2_SSH_CREDENTIAL_ID=aws-ec2-ssh-key
PRIVATE_VM_SSH_CREDENTIAL_ID=private-vm-ssh-key
```

**Notes:**
- `host.docker.internal` works in Docker Desktop environments. On Linux Docker Engine, configure an equivalent host-gateway mapping or set a reachable host address.
- If Jenkins is not containerised, use the backend host address reachable from the Jenkins process.
- Do not commit a populated `.env` file.
- Prefer AWS IAM roles or a local AWS shared credentials profile over long-lived keys where practical. Never print credentials in logs.

---

# 6. Two-day execution plan

Two days is an aggressive deadline. The developer/AI must prioritise a narrow end-to-end path instead of trying to implement every possible enterprise feature. Work in parallel only after API contracts and repository structure are agreed.

## Day 1 — Core application + CI/CD + AWS EC2

### Block 1: Foundation
- [ ] Inspect repository and agree on the folder structure.
- [ ] Create sample app and Dockerfile; verify local container health.
- [ ] Create FastAPI app, SQLite models and API schemas.
- [ ] Create React shell and New Deployment page.

### Block 2: Jenkins pipeline
- [ ] Set up Jenkins and the Pipeline job.
- [ ] Implement parameterised Jenkinsfile: checkout, test, Docker build, callback.
- [ ] Trigger Jenkins from FastAPI.
- [ ] Show queued/running/success/failed state in React.

### Block 3: First actual deployment
- [ ] Configure the existing AWS EC2 instance and SSH credential.
- [ ] Implement image transfer over SSH and remote Docker run.
- [ ] Verify the public health endpoint.
- [ ] Save deployment results and show them in the dashboard.

**Day 1 checkpoint:** user clicks Deploy in the BridgeOps dashboard, Jenkins runs, and the sample application is reachable on AWS EC2.

## Day 2 — Private target + firewall + Lambda + stabilisation

### Block 4: Private VirtualBox target
- [ ] Prepare Ubuntu VM, SSH and Docker.
- [ ] Implement VirtualBox status/start adapter.
- [ ] Add private VM target to Jenkins deployment routing.
- [ ] Verify deployment and private health endpoint.

### Block 5: Security rules
- [ ] Implement editable rule CRUD.
- [ ] Implement AWS Security Group apply operation.
- [ ] Implement UFW apply operation and test it on the private Ubuntu VM.
- [ ] Test that public SSH ingress is rejected.

### Block 6: Lambda, hybrid and final demo
- [ ] Implement AWS Lambda ZIP update stage and test an invocation if the pre-created function and IAM permissions are available. This is part of the requested AWS demonstration, not a separate cloud-provider integration.
- [ ] Implement hybrid deployment to both targets if both individual flows are stable.
- [ ] Test failure paths, remove mock success states and fix blocking defects.
- [ ] Finalise README, architecture diagram and demo screenshots.

**Day 2 checkpoint:** private deployment and editable security rules work. Lambda must be tested if its configured AWS function and permissions are available. Hybrid deployment is an additional demonstration once the individual targets are stable.

### Priority order if time runs short

1. Dashboard -> FastAPI -> Jenkins trigger works.
2. Real Docker deployment to AWS EC2 works.
3. Real deployment to private VirtualBox Ubuntu VM works.
4. AWS Security Group rule editing works.
5. Private UFW rule editing works.
6. AWS Lambda code update and invocation works (provided the pre-created function and IAM permissions are available).
7. Hybrid deployment works.
8. UI polish and optional charts.

The first six items provide the strongest demonstration of the stated AWS/security requirements. Do not sacrifice reliable EC2 and private VM deployment merely to add more provider logos or decorative UI. If Lambda credentials or the pre-created function are unavailable, document the blocker and keep the Lambda adapter/tests ready; do not fake a live Lambda result.

---

# 7. Manual prerequisites checklist

These steps require a human operator and valid accounts/physical resources. A coding AI cannot invent credentials or create access to the user's accounts.

- [ ] A development computer with Git, Python, Node.js/npm and Docker installed.
- [ ] Jenkins running and accessible from FastAPI and the browser.
- [ ] Git repository containing the BridgeOps project and sample application.
- [ ] AWS account, chosen region and an existing EC2 Linux instance.
- [ ] SSH key that can access the EC2 instance, stored in Jenkins Credentials.
- [ ] AWS IAM identity with narrowly scoped EC2 describe/security-group permissions and Lambda update permissions if Lambda is enabled.
- [ ] VirtualBox installed and one Ubuntu Server VM created.
- [ ] Ubuntu VM reachable over SSH with Docker installed.
- [ ] Private VM SSH key stored in Jenkins Credentials.
- [ ] Firewall/networking allows Jenkins to reach the two deployment targets and allows the browser to reach the intended app endpoints.

If an account or target is not available, complete its adapter and tests using dependency injection/mocked AWS responses, clearly label it **not live-tested**, and continue with the available real target. Do not fake a live cloud result.

---

# 8. Definition of done / grading checklist

The implementation is ready to demonstrate when the following can be checked:

- [ ] A user can select Public, Private, Hybrid or Lambda deployment in the UI.
- [ ] User input becomes Jenkins job parameters; GitHub Actions is not used.
- [ ] Jenkins checks out code, runs tests and builds a Docker image.
- [ ] A real AWS EC2 target can run the deployed sample application.
- [ ] A real VirtualBox-managed Ubuntu VM can run the deployed sample application.
- [ ] Public/private target status is visible in the dashboard.
- [ ] Firewall rules can be viewed, created, edited, deleted and applied to the configured target(s).
- [ ] Public SSH from all IPs is rejected by policy.
- [ ] Deployment history and per-target results persist in the database.
- [ ] Failed jobs show failure details; the UI never reports success before health checks pass.
- [ ] No secrets are committed or sent to the frontend.
- [ ] README explains exactly how to run and demonstrate the project.
- [ ] The system can be expanded by adding another target adapter without rewriting the deployment API/UI.

---

# 9. Future expansion (do not block the 2-day MVP)

After the prototype is working, extend it in this order:

1. Add provider adapters for Azure, GCP and Oracle Cloud.
2. Add additional hypervisor adapters (KVM, VMware, Hyper-V) behind the same target interface.
3. Add Terraform for repeatable infrastructure provisioning and teardown.
4. Add Kubernetes deployment targets and rollout/rollback support.
5. Replace SQLite with PostgreSQL and add database migrations.
6. Add user authentication, roles, audit trails and per-user cloud credentials.
7. Add a secrets manager / encrypted credential vault rather than relying on environment variables alone.
8. Add a container registry such as Amazon ECR so large images do not need to be copied as tar files over SSH.
9. Add deployment approval gates, rollback, autoscaling, monitoring and cost estimates.
10. Add multi-region and multi-account cloud support.

---

# 10. Instructions to the AI/developer implementing this file

1. Read this entire `task.md` before making changes.
2. Inspect the existing repository and report its current structure briefly.
3. Implement tasks in the stated priority order. Do not jump to optional expansion tasks while core acceptance criteria are incomplete.
4. Before editing, state the files you intend to create/change. Then implement a coherent task end to end.
5. After each task, run the relevant tests/build commands and fix errors before moving on.
6. Keep a progress checklist in this file or a separate `PROGRESS.md`; do not mark untested work complete.
7. Provide exact terminal commands for setup and testing. Never assume that credentials, AWS infrastructure, Jenkins or a VirtualBox VM already exist.
8. If a prerequisite is missing, explain the exact manual action required and continue with unrelated tasks.
9. Never write real secrets into source files. Ask the operator to add secrets to local environment variables/Jenkins Credentials.
10. Do not implement arbitrary SSH command execution, unrestricted firewall changes, open SSH to the internet, or public access to Jenkins/Docker.
11. Do not claim a cloud/hypervisor integration is working unless it has been tested against a real configured target. Distinguish unit tests, mocked tests and live integration tests.
12. At the end, provide: completed tasks, remaining tasks, tests run and results, required credentials/prerequisites, exact run commands, and a 3–5 minute demo script.

**First action:** inspect the existing repository, then implement Tasks 1–4 and the sample Docker application. Do not start with multi-cloud or multi-hypervisor support.
