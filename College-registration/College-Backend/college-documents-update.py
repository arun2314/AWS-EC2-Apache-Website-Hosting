"""Install on EC2 with sudo python3 college-documents-update.py."""
import os
import shutil
import sys
from pathlib import Path

BACKEND = r'''
from uuid import UUID, uuid4

from botocore.exceptions import BotoCoreError, ClientError
from flask import request
from werkzeug.utils import secure_filename

from settings import BUCKET_NAME
from storage import s3

LIMIT = 2 * 1024 * 1024
SLOTS = {
    "photo": "Passport-size photograph",
    "idProof": "Government photo identity proof",
    "marksheet": "Latest mark sheet",
    "signature": "Signature",
}
FORMATS = {
    ".jpg": (b"\xff\xd8\xff", "image/jpeg"),
    ".jpeg": (b"\xff\xd8\xff", "image/jpeg"),
    ".png": (b"\x89PNG\r\n\x1a\n", "image/png"),
    ".pdf": (b"%PDF-", "application/pdf"),
}


def register_document_routes(app, table):
    @app.post("/api/application-documents")
    def submit_documents():
        # Four 2 MiB files plus space for the multipart headers.
        request.max_content_length = 9 * 1024 * 1024
        existing_id = request.form.get("applicationId", "")
        student = request.form.get("studentName", "").strip()
        if not student or len(student) > 100:
            return {"error": "Enter a student name of 1 to 100 characters."}, 400

        try:
            application_id = str(UUID(existing_id)) if existing_id else str(uuid4())
        except ValueError:
            return {"error": "Enter a valid AWS application ID."}, 400

        old = {}
        if existing_id:
            try:
                old = table.get_item(
                    Key={"applicationId": application_id}, ConsistentRead=True
                ).get("Item", {})
            except (BotoCoreError, ClientError):
                app.logger.exception("Could not read application %s", application_id)
                return {"error": "Could not read the application from AWS."}, 502
            if not old or old.get("studentName") != student:
                return {"error": "No AWS application matches that ID and student name."}, 404

        documents = dict(old.get("documents", {}))
        # The original one-file endpoint stored the marksheet as documentKey.
        if old.get("documentKey") and "marksheet" not in documents:
            key = old["documentKey"]
            documents["marksheet"] = {"key": key, "fileName": key.rsplit("/", 1)[-1]}

        revision = str(uuid4())
        uploads = {}
        for slot, label in SLOTS.items():
            file = request.files.get(slot)
            if file is None or not file.filename:
                if slot not in documents:
                    return {"error": f"Select the file for {label}."}, 400
                continue

            filename = secure_filename(file.filename)
            ext = Path(filename).suffix.lower()
            if ext not in FORMATS or (ext == ".pdf" and slot in {"photo", "signature"}):
                return {"error": f"Choose a supported file for {label}."}, 400
            signature, content_type = FORMATS[ext]
            data = file.stream.read(LIMIT + 1)
            if len(data) > LIMIT or not data.startswith(signature):
                return {"error": f"{label} must match its file type and be at most 2 MiB."}, 400

            key = f"applications/{application_id}/{slot}/{revision}/{filename}"
            documents[slot] = {
                "key": key, "fileName": filename,
                "mimeType": content_type, "size": len(data),
            }
            uploads[slot] = data

        if not uploads:
            return {"error": "Choose at least one document to replace."}, 400

        item = {
            **old,
            "applicationId": application_id,
            "studentName": student,
            "status": "submitted",
            "documents": documents,
            "documentKey": documents["marksheet"]["key"],
            "documentRevision": revision,
        }
        if not old:
            condition = {"ConditionExpression": "attribute_not_exists(applicationId)"}
        elif "documentRevision" in old:
            condition = {
                "ConditionExpression": "documentRevision = :revision",
                "ExpressionAttributeValues": {":revision": old["documentRevision"]},
            }
        else:
            condition = {
                "ConditionExpression": "attribute_exists(applicationId) AND attribute_not_exists(documentRevision)"
            }

        try:
            for slot, data in uploads.items():
                doc = documents[slot]
                s3.put_object(
                    Bucket=BUCKET_NAME, Key=doc["key"], Body=data,
                    ContentType=doc["mimeType"],
                )
            table.put_item(Item=item, **condition)
        except (BotoCoreError, ClientError) as error:
            app.logger.exception("Could not save documents for %s", application_id)
            if isinstance(error, ClientError) and error.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return {"error": "The application changed. Reload before trying again."}, 409
            return {"error": "Could not save the documents. Check the Flask terminal."}, 502

        return {"applicationId": application_id, "status": "submitted"}, 200 if old else 201
'''
BACKEND = 'from pathlib import Path\n' + BACKEND

BRIDGE = r'''
  async function saveAwsDocuments(submitLocal, replacing) {
    const button = document.getElementById("next");
    if (button.disabled) return false;

    const personal = collect().personal;
    const name = [personal.firstName, personal.lastName].join(" ").trim();
    const storageKey = "northstar.awsApplicationId." + bundle.application.id;
    let applicationId = localStorage.getItem(storageKey);
    const formData = new FormData();
    formData.append("studentName", name);
    let filesSelected = 0;
    for (const slot of DOC_IDS) {
      const file = document.getElementById(slot).files[0];
      if (file) {
        formData.append(slot, file);
        filesSelected += 1;
      }
    }

    if (replacing && !filesSelected) {
      throw new Error("Choose the document files you want to replace.");
    }
    if (replacing && !applicationId) {
      applicationId = (prompt("Paste the AWS application ID from DynamoDB. Use the ID for this student.") || "").trim();
      if (!applicationId) return false;
    }
    if (!applicationId && filesSelected !== DOC_IDS.length) {
      throw new Error("Go back to Documents and select all four files in this browser session.");
    }
    if (applicationId) formData.append("applicationId", applicationId);

    button.disabled = true;
    try {
      const response = await fetch("/api/application-documents", {
        method: "POST",
        body: formData
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.applicationId) {
        throw new Error(result.error || "The documents could not be saved to AWS.");
      }
      localStorage.setItem(storageKey, result.applicationId);
      bundle = submitLocal();
      alert("Documents saved to AWS. Application ID: " + result.applicationId);
      return true;
    } finally {
      button.disabled = false;
    }
  }

'''

def main():
    if os.geteuid() != 0 or not os.environ.get("SUDO_USER"):
        sys.exit("Run with sudo from your usual EC2 login.")
    import pwd
    home = Path(pwd.getpwnam(os.environ["SUDO_USER"]).pw_dir)
    app = home / "college-backend/app.py"
    module = app.with_name("application_documents.py")
    js = Path("/var/www/html/college/js/apply.js")
    html = js.parent.parent / "apply.html"
    install_line = "\nfrom application_documents import register_document_routes\nregister_document_routes(app, table)\n"
    source = app.read_text()
    script = js.read_text()
    page = html.read_text()
    if install_line in source or "async function saveAwsDocuments(" in script:
        sys.exit("The update is already present or partially installed. Check your files before retrying.")
    if 'app = Flask(__name__)' not in source or 'table = boto3.resource(' not in source:
        sys.exit("app.py differs from the version expected. No files were changed.")

    start = script.find('      const marksheet = document.getElementById("marksheet").files[0];')
    anchor = '      bundle = NS.submitApplication(collect());'
    if start >= 0:
        boundary = script.find('    } catch (error) {', start)
        end = script.find('      location.href = "status.html";', start)
        if end < 0 or (boundary >= 0 and boundary < end) or anchor not in script[start:end]:
            sys.exit("The single-file submit code differs from the expected version.")
        script = script[:start] + anchor + "\n" + script[end:]

    changes = {
        anchor: '      if (!(await saveAwsDocuments(() => NS.submitApplication(collect()), false))) return;',
        '        bundle = NS.resubmitDocuments();': '        if (!(await saveAwsDocuments(() => NS.resubmitDocuments(), true))) return;',
        '  async function onNext() {': BRIDGE + '  async function onNext() {',
    }
    for before, after in changes.items():
        if script.count(before) != 1:
            sys.exit("apply.js differs from the expected version. No files were changed.")
        script = script.replace(before, after, 1)

    page = page.replace('src="js/apply.js"', 'src="js/apply.js?documents=1"')
    page = page.replace(
        'Accepted files are checked on this device. The application stores the file name, type, and size. Each file must be 2 MB or smaller.',
        'Each file must be 2 MiB or smaller. Choose all required files before submitting. For a resubmission, choose the files you need to replace.',
    )
    updated_app = source.rstrip() + "\n" + install_line
    compile(updated_app, str(app), "exec")
    compile(BACKEND, str(module), "exec")
    backup_dir = app.parent / "before-documents"
    for path in (app, js, html):
        backup = backup_dir / path.name
        if backup.exists():
            sys.exit(f"A backup already exists at {backup}. No files were changed.")
    if module.exists():
        sys.exit("The backend module already exists. No files were changed.")

    backup_dir.mkdir(mode=0o700, exist_ok=True)
    for path in (app, js, html):
        shutil.copy2(path, backup_dir / path.name)
    module.write_text(BACKEND)
    app.write_text(updated_app)
    js.write_text(script)
    html.write_text(page)
    print("Installed. Restart Flask before testing the registration page.")


if __name__ == "__main__":
    main()
