# College Student Registration Website on AWS EC2

This project hosts an existing HTML, CSS and JavaScript website on an Amazon Linux 2023 EC2 instance in Mumbai. Apache serves the homepage at `/college/` and the application form at `/college/apply.html`.

The goal is to practise installing a Linux web server, uploading website files and testing access from a browser. This is a frontend demo. Use fictional student details only. The setup uses HTTP and does not include a backend or database.

## Architecture

```mermaid
flowchart TD
    B[Browser] -->|HTTP on port 80| A
    L[Administrator] -->|SSH or SCP on port 22| E
    subgraph M["EC2 · Amazon Linux 2023 · Mumbai"]
        A[Apache httpd] --> F["/var/www/html/college/"]
        E[ec2-user] -->|Deploy website files| F
    end
```

## 1. Prepare the EC2 instance

Use an existing Amazon Linux 2023 instance or launch one in **Asia Pacific (Mumbai)** (`ap-south-1`). For direct browser access, use a public subnet with a route to an internet gateway and assign a public IPv4 address. Check your AWS plan for applicable charges.

Configure these inbound security group rules.

| Type | TCP port | Source |
| --- | --- | --- |
| SSH | 22 | My IP |
| HTTP | 80 | Anywhere IPv4 (`0.0.0.0/0`) for a public demo, or My IP for private testing |

## 2. Install Apache

On your computer, open Git Bash in the directory containing your key and the extracted `College-registration` folder. Replace `your-key.pem` and `PUBLIC_IP` throughout with your key filename and the instance's public IPv4 address.

```bash
ssh -i "your-key.pem" ec2-user@PUBLIC_IP
```

Run these commands on EC2. The `--now` option starts Apache immediately and `enable` makes it start after a reboot.

```bash
sudo dnf install -y httpd
sudo systemctl enable --now httpd
systemctl is-active httpd
sudo mkdir -p /var/www/html/college
```

The service check should print `active`.

## 3. Upload the website

Keep the SSH session open. In a second Git Bash window on your computer, open the same local directory and run the following command.

```bash
scp -i "your-key.pem" -r College-registration ec2-user@PUBLIC_IP:/home/ec2-user/
```

Back in the EC2 session, copy the contents of the uploaded folder into Apache's web directory. This replaces files with matching names.

```bash
sudo cp -R /home/ec2-user/College-registration/. /var/www/html/college/
sudo find /var/www/html/college -type d -exec chmod 755 {} +
sudo find /var/www/html/college -type f -exec chmod 644 {} +
ls /var/www/html/college/
```

The trailing `/.` copies the folder contents so that `index.html` sits directly inside `college/`.

```text
/var/www/html/college/
├── index.html
├── apply.html
├── login.html
├── status.html
├── admin.html
├── css/
│   └── style.css
└── js/
    ├── admin.js
    ├── apply.js
    ├── auth.js
    ├── script.js
    ├── status.js
    └── store.js
```

## 4. Verify the deployment

Run these checks on EC2. Both should return `200 OK`.

```bash
curl -I http://localhost/college/
curl -I http://localhost/college/css/style.css
```

Open `http://PUBLIC_IP/college/` in a browser. Confirm that the homepage loads with styling and that you can open `http://PUBLIC_IP/college/apply.html`.

| Problem | What to check |
| --- | --- |
| Browser times out but local checks pass | Confirm the current public IP, inbound TCP port 80 and public subnet route. |
| 404 or directory listing | Check that the homepage is at `/var/www/html/college/index.html`. Linux filenames are case-sensitive. |
| Apache test page appears | Include `/college/` at the end of the URL. |

## GitHub and cleanup

Add the website source folder and this README to the repository. Keep private keys, credentials and student data out of Git. For deployment evidence, include a screenshot of the homepage and the terminal checks.

Stop the demo instance when idle. Storage may still incur charges. After a stop and start, check the current public IPv4 address before testing again.

## Author

Arun Kumar
