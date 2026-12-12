# College Student Registration Website on AWS EC2 with Flask Backend

## 📌 Project Overview

This project demonstrates the deployment of a **College Student Registration Website** on an Amazon Linux 2023 EC2 instance hosted in the AWS Mumbai region (`ap-south-1`).

The application integrates a frontend developed using HTML, CSS and JavaScript with a Python Flask backend. Apache HTTP Server is used to serve the frontend, while Flask handles backend application requests.

SSH tunnelling is configured to establish a secure connection between the local development machine and the EC2 instance.

### Technologies Used

- **Cloud Platform:** Amazon Web Services (AWS)
- **Compute Service:** Amazon EC2
- **Operating System:** Amazon Linux 2023
- **Web Server:** Apache HTTP Server
- **Frontend:** HTML, CSS, JavaScript
- **Backend:** Python Flask
- **Connection:** SSH Tunnelling
- **Region:** Asia Pacific (Mumbai) – `ap-south-1`

---

## 🏗️ Project Architecture

text

```
                  USER / WEB BROWSER
                         |
                         |
                         v
              COLLEGE REGISTRATION
                    FRONTEND
                HTML / CSS / JS
                         |
                         v
                APACHE WEB SERVER
                  Port 80 (EC2)
                         |
                         |
                  API REQUESTS
                         |
                         v
                  FLASK BACKEND
                 Python Application
                   Port 8000
                         |
                         v
                 APPLICATION LOGIC
                         |
                         v
                  API RESPONSES


              SSH PORT FORWARDING
                         |
                         v
                 LOCAL COMPUTER
                  Git Bash / SSH
                         |
                         v
                LOCAL PORT 8081
                         |
                         v
                  EC2 APACHE

```

### Architecture Explanation

1. The user accesses the college registration website through a web browser.
2. Apache serves the frontend files from the EC2 instance.
3. The frontend communicates with Flask through backend API requests.
4. Flask processes application requests and returns responses.
5. SSH tunnelling provides secure access to the EC2-hosted Apache service from the local machine.
6. An additional SSH port-forwarding rule can provide local access to Flask when required.

---

## ☁️ 1. Prepare the AWS EC2 Instance

Launch an EC2 instance with the following configuration:

| **Configuration** | **Value**             |
| ----------------- | --------------------- |
| AMI               | Amazon Linux 2023     |
| Region            | Asia Pacific (Mumbai) |
| Region Code       | ap-south-1            |
| Instance Access   | SSH                   |
| Public IPv4       | Enabled               |
| Network           | Public Subnet         |
| Web Server        | Apache                |

### Security Group Configuration

Configure the following inbound rules:

| **Type** | **Protocol** | **Port** | **Source** |
| -------- | ------------ | -------- | ---------- |
| SSH      | TCP          | 22       | My IP      |
| HTTP     | TCP          | 80       | 0.0.0.0/0  |

For private testing, HTTP access can also be restricted to your IP address.

**Note:** AWS charges may apply depending on instance type, storage and other resources.

---

## 🖥️ 2. Connect to the EC2 Instance

Open Git Bash on your local computer.

Navigate to the folder containing your EC2 private key.

Connect using SSH:

bash

```
ssh -i "College-registration-server.pem" ec2-user@PUBLIC_IP

```

Replace `PUBLIC_IP` with the public IPv4 address of your EC2 instance.

---

## 🌐 3. Install and Configure Apache

Run the following commands inside the EC2 terminal:

bash

```
sudo dnf install -y httpd

```

Start Apache and enable it automatically after reboot:

bash

```
sudo systemctl enable --now httpd

```

Check the Apache service status:

bash

```
systemctl is-active httpd

```

Expected output:

text

```
active

```

Create the website directory:

bash

```
sudo mkdir -p /var/www/html/college

```

---

## 📤 4. Upload the Frontend Website to EC2

Open a second Git Bash terminal on your local computer.

Upload the extracted frontend project folder:

bash

```
scp -i "College-registration-server.pem" -r College-registration ec2-user@PUBLIC_IP:/home/ec2-user/

```

Return to your EC2 SSH terminal.

Copy the website files into Apache's document root:

bash

```
sudo cp -R /home/ec2-user/College-registration/. /var/www/html/college/

```

Configure directory and file permissions:

bash

```
sudo find /var/www/html/college -type d -exec chmod 755 {} +

sudo find /var/www/html/college -type f -exec chmod 644 {} +

```

Verify the uploaded files:

bash

```
ls /var/www/html/college/

```

### Frontend Directory Structure

text

```
/var/www/html/college/
│
├── index.html
├── apply.html
├── login.html
├── status.html
├── admin.html
│
├── css/
│   └── style.css
│
└── js/
    ├── admin.js
    ├── apply.js
    ├── auth.js
    ├── script.js
    ├── status.js
    └── store.js

```

---

## 🐍 5. Configure the Flask Backend

The backend is developed using Python Flask and runs separately from Apache on the EC2 instance.

Backend project location:

text

```
/home/ec2-user/college-backend/

```

Expected backend structure:

text

```
college-backend/
│
├── app.py
│
└── .venv/
    └── bin/
        └── python

```

The Python virtual environment contains Flask and the required dependencies.

### Start the Flask Application

Execute the following command inside the EC2 terminal:

bash

```
~/college-backend/.venv/bin/python -m flask --app ~/college-backend/app.py run --host 127.0.0.1 --port 8000

```

### Command Explanation

| **Option**         | **Description**                           |
| ------------------ | ----------------------------------------- |
| `--app`            | Specifies the Flask application           |
| `app.py`           | Python backend application file           |
| `--host 127.0.0.1` | Runs Flask on the EC2 localhost interface |
| `--port 8000`      | Specifies the Flask application port      |

Expected Flask address:

text

```
http://127.0.0.1:8000

```

Keep this terminal session running while testing the backend.

**Important:** Flask's built-in development server is intended for development and testing. Production deployments should use a production WSGI server such as Gunicorn.

---

## 🔐 6. Establish SSH Tunnelling

SSH tunnelling is used to securely connect the local computer to the Apache server running on EC2.

Open another Git Bash terminal on your local computer.

Execute the following command:

bash

```
ssh -i ~/Downloads/College-registration-server.pem \
  -N -o ExitOnForwardFailure=yes \
  -L 127.0.0.1:8081:127.0.0.1:80 \
  ec2-user@PUBLIC_IP

```

### Explanation of SSH Command

| **Parameter**                 | **Description**                                |
| ----------------------------- | ---------------------------------------------- |
| `-i`                          | Specifies the private key                      |
| `-N`                          | Does not execute a remote command              |
| `-o ExitOnForwardFailure=yes` | Exits if port forwarding cannot be established |
| `-L`                          | Enables local port forwarding                  |
| `127.0.0.1:8081`              | Local machine IP and port                      |
| `127.0.0.1:80`                | EC2 Apache IP and port                         |
| `ec2-user`                    | EC2 username                                   |
| `PUBLIC_IP`                   | EC2 public IPv4 address                        |

### SSH Tunnel Architecture

text

```
LOCAL COMPUTER
      |
      |
      v
127.0.0.1:8081
      |
      |
      v
   SSH TUNNEL
      |
      |
      v
AWS EC2 INSTANCE
      |
      |
      v
APACHE SERVER
127.0.0.1:80

```

### Access the Website

Open your browser and enter:

text

```
http://127.0.0.1:8081/college/

```

The college registration website should now be accessible through the SSH tunnel.

### Optional: Forward the Flask Port

The above SSH command forwards Apache port 80 only.

To access Flask directly from your local computer, add another port-forwarding option:

bash

```
-L 127.0.0.1:8000:127.0.0.1:8000

```

Complete SSH command:

bash

```
ssh -i ~/Downloads/College-registration-server.pem \
  -N -o ExitOnForwardFailure=yes \
  -L 127.0.0.1:8081:127.0.0.1:80 \
  -L 127.0.0.1:8000:127.0.0.1:8000 \
  ec2-user@PUBLIC_IP

```

The local machine can then access:

**Frontend:**

text

```
http://127.0.0.1:8081/college/

```

**Flask Backend:**

text

```
http://127.0.0.1:8000/

```

The Flask root route must be defined in `app.py` for the backend URL to return a successful response.

---

## 🔗 7. Frontend and Backend Integration

The frontend communicates with the Flask backend through HTTP API requests.

Example JavaScript API request:

javascript

```
fetch('http://127.0.0.1:8000/api/register', {
    method: 'POST',
    headers: {
        'Content-Type': 'application/json'
    },
    body: JSON.stringify({
        name: 'Demo Student',
        email: 'student@example.com',
        course: 'Computer Science'
    })
})
.then(response => response.json())
.then(data => {
    console.log('Registration Response:', data);
})
.catch(error => {
    console.error('Error:', error);
});

```

The Flask application must implement the corresponding `/api/register` endpoint.

**Note:** The example uses fictional student information. Direct frontend requests to Flask through a separate port may require CORS configuration.

For a same-origin deployment, Apache can alternatively be configured as a reverse proxy to Flask. In that setup, frontend requests can use a relative API URL such as `/api/register`.

---

## ✅ 8. Verify the Deployment

Run the following commands inside the EC2 terminal.

### Check Apache Status

bash

```
systemctl is-active httpd

```

Expected:

text

```
active

```

### Test the Homepage

bash

```
curl -I http://localhost/college/

```

### Test CSS File

bash

```
curl -I http://localhost/college/css/style.css

```

### Test Flask Backend

bash

```
curl -I http://127.0.0.1:8000/

```

The Flask root route must exist for this test to return HTTP 200.

### Browser Testing

Open:

text

```
http://127.0.0.1:8081/college/

```

Verify the following:

- Homepage loads successfully.
- CSS styling is displayed correctly.
- Student application form opens.
- JavaScript functions work correctly.
- Frontend API requests reach Flask.
- Flask returns the expected API responses.

---

## 🛠️ 9. Troubleshooting

| **Problem**                      | **Possible Solution**                                  |
| -------------------------------- | ------------------------------------------------------ |
| Browser connection timeout       | Check EC2 public IP, security group and SSH connection |
| Apache 404 error                 | Verify `index.html` is inside `/var/www/html/college/` |
| Apache test page appears         | Include `/college/` in the URL                         |
| Flask connection refused         | Ensure Flask is running on port 8000                   |
| SSH tunnel connection fails      | Verify private key, public IP and SSH access           |
| Frontend cannot connect to Flask | Check API URL, port forwarding and CORS                |
| CSS not loading                  | Verify CSS paths and file permissions                  |
| API returns 404                  | Check whether the Flask endpoint exists                |
| SSH tunnel stops working         | Check whether the SSH session is still active          |

---

## 📂 10. Project Repository Structure

Recommended GitHub repository structure:

text

```
College-Student-Registration/
│
├── College-registration/
│   ├── index.html
│   ├── apply.html
│   ├── login.html
│   ├── status.html
│   ├── admin.html
│   │
│   ├── css/
│   │   └── style.css
│   │
│   └── js/
│       ├── admin.js
│       ├── apply.js
│       ├── auth.js
│       ├── script.js
│       ├── status.js
│       └── store.js
│
├── college-backend/
│   └── app.py
│
├── README.md
│
└── .gitignore

```

### Recommended `.gitignore`

gitignore

```
# Python
__pycache__/
*.pyc
.venv/

# Environment variables
.env

# AWS private keys
*.pem

# IDE files
.vscode/
.idea/

# Logs
*.log

```

**Security:** Never upload AWS private keys, passwords, credentials, environment secrets or real student information to GitHub.

---

## 📸 11. Deployment Evidence

For project documentation and submission, capture the following screenshots:

1. AWS EC2 instance running in the Mumbai region.
2. EC2 security group inbound rules.
3. Apache installation and active service status.
4. Frontend files uploaded to the Apache directory.
5. Flask backend running on port 8000.
6. SSH tunnel successfully established in Git Bash.
7. College registration homepage in the browser.
8. Student application form in the browser.
9. Successful Apache HTTP response.
10. Successful Flask API response.

---

## 💰 12. AWS Resource Cleanup

To avoid unnecessary AWS costs:

- Stop the EC2 instance when it is not in use.
- Review attached EBS storage charges.
- Review any allocated Elastic IP charges.
- Remove unused AWS resources when the project is complete.
- Check the public IPv4 address after restarting the instance, as it may change.

---

## 🎯 13. Project Outcome

Successfully deployed a College Student Registration Website using AWS EC2 with frontend and backend integration.

The project demonstrates practical experience with:

- Launching and configuring an AWS EC2 instance.
- Working with Amazon Linux 2023.
- Installing and managing Apache HTTP Server.
- Uploading and hosting frontend files.
- Developing and running a Python Flask backend.
- Connecting frontend and backend applications through API requests.
- Establishing SSH tunnelling and port forwarding.
- Testing website accessibility and backend connectivity.
- Managing cloud infrastructure and deployment resources.

### Final Technology Stack

| **Layer**         | **Technology**        |
| ----------------- | --------------------- |
| Cloud Hosting     | AWS EC2               |
| Region            | Mumbai (`ap-south-1`) |
| Operating System  | Amazon Linux 2023     |
| Web Server        | Apache HTTP Server    |
| Frontend          | HTML, CSS, JavaScript |
| Backend           | Python Flask          |
| Apache Port       | 80                    |
| Flask Port        | 8000                  |
| Local Tunnel Port | 8081                  |
| Connection        | SSH Port Forwarding   |

---

**Project Type:** Cloud Computing / Web Application Deployment

**Purpose:** Educational and demonstration project

**Data:** Fictional student details only

**Deployment:** AWS EC2 with Apache and Flask