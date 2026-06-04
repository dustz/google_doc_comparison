function onOpen() {
  DocumentApp.getUi()
    .createMenu('Version tools')
    .addItem('Open diff & backup sidebar', 'showSidebar')
    .addToUi();
}

function showSidebar() {
  var revisions = listRevisions();
  var template = HtmlService.createTemplateFromFile('Sidebar');
  template.revisions = revisions;
  var html = template.evaluate().setTitle('Diff & Backup');
  DocumentApp.getUi().showSidebar(html);
}

/* ----------------------------------------------------------
   LIST REVISIONS (Drive API v2)
---------------------------------------------------------- */

function listRevisions() {
  var fileId = DocumentApp.getActiveDocument().getId();
  var revs = Drive.Revisions.list(fileId).items;

  return revs
    .filter(function(r) {
      return r.modifiedDate && r.lastModifyingUser;
    })
    .map(function(r) {
      return {
        id: r.id,
        modified: r.modifiedDate,
        user: r.lastModifyingUser.displayName || 'Unknown'
      };
    });
}

/* ----------------------------------------------------------
   OPTIONAL BACKUP: CREATE OR REPLACE _bak_
---------------------------------------------------------- */

function createOrReplaceBackup() {
  var doc = DocumentApp.getActiveDocument();
  var docId = doc.getId();
  var docName = doc.getName();

  var file = DriveApp.getFileById(docId);
  var parent = file.getParents().hasNext() ? file.getParents().next() : null;
  if (!parent) {
    throw new Error('Could not determine parent folder.');
  }

  var bakName = '_bak_' + docName;

  var existing = parent.getFilesByName(bakName);
  while (existing.hasNext()) {
    existing.next().setTrashed(true);
  }

  var bakFile = file.makeCopy(bakName, parent);

  return {
    id: bakFile.getId(),
    url: bakFile.getUrl(),
    name: bakName
  };
}

/* ----------------------------------------------------------
   DELETE EXISTING TRANSIENT FILES BY NAME PREFIX
---------------------------------------------------------- */

function deleteIfExists(prefix) {
  var files = DriveApp.getFiles();
  while (files.hasNext()) {
    var f = files.next();
    if (f.getName().startsWith(prefix)) {
      f.setTrashed(true);
    }
  }
}

/* ----------------------------------------------------------
   EXPORT REVISION AS NEW GOOGLE DOC (TRANSIENT v0/v1)
---------------------------------------------------------- */

function exportRevisionAsDoc(fileId, revId, prefix) {
  // Remove any previous transient with same prefix + revId
  deleteIfExists(prefix + '_' + revId);

  var rev = Drive.Revisions.get(fileId, revId);

  var exportUrl = rev.exportLinks[
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ];

  var token = ScriptApp.getOAuthToken();
  var blob = UrlFetchApp.fetch(exportUrl, {
    headers: { Authorization: 'Bearer ' + token }
  }).getBlob();

  var timestamp = rev.modifiedDate.replace(/[:T\-Z]/g, '').slice(0, 14);
  var newName = prefix + '_' + revId + '_' + timestamp;

  var newFile = Drive.Files.insert(
    { title: newName, mimeType: MimeType.GOOGLE_DOCS },
    blob
  );

  return {
    id: newFile.id,
    url: 'https://docs.google.com/document/d/' + newFile.id + '/edit',
    name: newName
  };
}

/* ----------------------------------------------------------
   PREPARE TWO EXPORTED VERSIONS AND RUN DIFF
---------------------------------------------------------- */

function prepareAndDiff(oldRevId, newRevId) {
  var doc = DocumentApp.getActiveDocument();
  var fileId = doc.getId();
  var originalName = doc.getName();

  var oldCopy = exportRevisionAsDoc(fileId, oldRevId, 'old');
  var newCopy = exportRevisionAsDoc(fileId, newRevId, 'new');

  var diff = runInlineDiff(oldCopy.id, newCopy.id, originalName);

  return diff;
}

/* ----------------------------------------------------------
   INLINE DIFF ENGINE (CREATES _diff_<original_doc_name>)
---------------------------------------------------------- */

function runInlineDiff(idOld, idNew, originalName) {
  // Remove any previous diff doc
  deleteIfExists('_diff_' + originalName);

  var docOld = DocumentApp.openById(idOld);
  var docNew = DocumentApp.openById(idNew);

  var textOld = docOld.getBody().getText();
  var textNew = docNew.getBody().getText();

  var tokensOld = tokenize(textOld);
  var tokensNew = tokenize(textNew);

  var diff = computeDiff(tokensOld, tokensNew);

  var resultName = '_diff_' + originalName;
  var resultDoc = DocumentApp.create(resultName);
  var body = resultDoc.getBody();
  body.clear();

  body.appendParagraph('Inline diff (text-only)').setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph('Deletions = red strikethrough, Additions = green bold.');
  body.appendParagraph('');

  var p = body.appendParagraph('');
  var text = p.editAsText();

  diff.forEach(function(part) {
    if (part.type === 'equal') {
      appendStyledText(text, part.tokens.join(''), {});
    } else if (part.type === 'delete') {
      appendStyledText(text, part.tokens.join(''), {
        STRIKETHROUGH: true,
        FOREGROUND_COLOR: '#cc0000'
      });
    } else if (part.type === 'insert') {
      appendStyledText(text, part.tokens.join(''), {
        BOLD: true,
        FOREGROUND_COLOR: '#008800'
      });
    }
  });

  return {
    id: resultDoc.getId(),
    url: resultDoc.getUrl(),
    name: resultName
  };
}

/* ----------------------------------------------------------
   DIFF HELPERS
---------------------------------------------------------- */

function tokenize(text) {
  var tokens = [];
  var regex = /(\s+|[^\s]+)/g;
  var match;
  while ((match = regex.exec(text)) !== null) {
    tokens.push(match[0]);
  }
  return tokens;
}

function appendStyledText(textElement, content, style) {
  if (!content) return;
  var start = textElement.getText().length;
  textElement.appendText(content);
  var end = textElement.getText().length - 1;
  if (end >= start) {
    textElement.setAttributes(start, end, style);
  }
}

function computeDiff(a, b) {
  var n = a.length, m = b.length;
  var dp = Array(n + 1).fill().map(function() {
    return Array(m + 1).fill(0);
  });

  for (var i = n - 1; i >= 0; i--) {
    for (var j = m - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  var result = [];
  function push(type, token) {
    var last = result[result.length - 1];
    if (last && last.type === type) {
      last.tokens.push(token);
    } else {
      result.push({ type: type, tokens: [token] });
    }
  }

  var x = 0, y = 0;
  while (x < n && y < m) {
    if (a[x] === b[y]) {
      push('equal', a[x]);
      x++; y++;
    } else if (dp[x + 1][y] >= dp[x][y + 1]) {
      push('delete', a[x]);
      x++;
    } else {
      push('insert', b[y]);
      y++;
    }
  }
  while (x < n) {
    push('delete', a[x]);
    x++;
  }
  while (y < m) {
    push('insert', b[y]);
    y++;
  }

  return result;
}

