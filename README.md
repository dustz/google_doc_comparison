# Google Doc Comparison

A Google Docs extension that provides Confluence-style, text-only version comparison between any two versions of a Google Document.

## Overview

Google Doc Comparison enhances Google Docs' built-in version history capabilities by enabling content-focused comparisons between any two document versions. Unlike Google's native comparison feature, which is limited to consecutive versions and includes formatting, styling, and layout changes, this extension highlights only textual content changes, making it easier to review document edits.

## Features

The extension adds a **Version Tools** menu to Google Docs, providing access to a **Diff & Backup** sidebar with the following capabilities:

* Create and maintain document backups.
* Select any two versions from the document's version history using dropdown menus.
* Generate a text-only comparison between selected versions.
* Display differences as inline additions and deletions, similar to Confluence's version comparison view.
* Ignore formatting, styling, and layout changes to focus exclusively on content modifications.

## Installation

The extension is installed as an Apps Script project within an individual Google Document.

### Steps

1. Open the target Google Document.
2. Select **Extensions → Apps Script** to open the Apps Script editor.
3. In the editor, click the **+** icon next to **Services**.
4. Add **Drive API** version **v2**.

   * This service is required to access document revision history and generate comparison output.
5. Replace the contents of `Code.gs` with the provided source code.
6. Click the **+** icon next to **Files** and create a new file named `Sidebar.html`.
7. Copy the contents of `Sidebar.html` into the newly created file.
8. Save the project.
9. Reload the Google Document if necessary. A new **Version Tools** menu will appear in the document menu bar.

## Usage

Google Docs automatically stores document revisions as edits are made. This extension enables comparison of any two versions in the revision history while ignoring formatting and layout changes, resulting in a clean, content-only diff.

### Comparing Document Versions

1. Open the **Version Tools** menu.
2. Select **Open Diff & Backup Sidebar**.
3. The **Diff & Backup** sidebar will appear on the right side of the document.
4. (Optional) Click **Create/Replace *bak* Backup** to create a backup copy of the current document.

   * Backup documents are prefixed with `_bak_`.
5. From the **Select OLD Version** dropdown, choose the baseline version for comparison.
6. From the **Select NEW Version** dropdown, choose the target version for comparison.

   * The selected versions do not need to be in chronological order.
7. Click **Run Inline Diff**.
8. A new Google Document containing the comparison results will be generated in Google Drive.
9. Click the generated link displayed in the sidebar to open the comparison document.

### Notes

* Due to current Google Drive API limitations, version entries are displayed using timestamps only.
* Custom version names are not currently available through the implemented API.
* Comparison output focuses exclusively on textual content changes and excludes formatting, styling, and layout modifications.
* The generated _bak_ and _diff_ files are **idempotence** for a document so the tool won't leave too many transient temp files on google drive. 

