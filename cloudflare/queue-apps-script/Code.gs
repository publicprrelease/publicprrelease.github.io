// NewsPRly PR queue. Paste this whole block, replacing anything already there.
// Then run setup once. Nothing else to edit: the sheet ids are below.
//
// What it does:
//  - doPost: the website's intake service sends each submission here, and it
//    becomes one row in the Queue tab. The same submission twice updates the
//    same row instead of adding a second one.
//  - syncApproved: every 5 minutes, copies the rows you set to Approve into the
//    public "Approved" sheet that the site build reads. Set a row to Reject and
//    it disappears from that sheet, and the next build takes the page down.

var QUEUE_TAB = 'Queue';
var PUBLIC_SHEET_ID = '1Li_Ewch1ScSH2RqGkaz3gGHyhJkCqZMVek5WwqiPQ68';
var SITE = 'https://publicprrelease.github.io';
// Status stays in column K and Live URL in L. New columns are appended after
// them, never inserted before, so his eye and his data validation keep working.
var HEADERS = ['Submission id','Received','Headline','Beat','Summary','Body','Company',
               'Contact name','Contact email','Image','Status','Live URL',
               'Image alt','Photo credit','Source URL',
               'Industry tags','Feature tags','Free keywords'];
var PUBLIC_HEADERS = ['Submission id','Approved on','Headline','Beat','Summary','Body','Company','Image','Live URL',
                      'Image alt','Photo credit','Source URL','Industry tags','Feature tags','Free keywords'];

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var q = ss.getSheetByName(QUEUE_TAB) || ss.insertSheet(QUEUE_TAB, 0);
  q.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
  q.setFrozenRows(1);
  var rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['Pending', 'Approve', 'Reject'], true)
    .setAllowInvalid(false)
    .build();
  q.getRange(2, 11, Math.max(q.getMaxRows() - 1, 1), 1).setDataValidation(rule);
  q.setColumnWidth(1, 300); q.setColumnWidth(3, 320); q.setColumnWidth(6, 420);
  q.setColumnWidth(11, 110); q.setColumnWidth(12, 320);

  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'syncApproved') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('syncApproved').timeBased().everyMinutes(5).create();

  var url = '';
  try { url = ScriptApp.getService().getUrl() || ''; } catch (e) { url = ''; }
  var info = ss.getSheetByName('How it works') || ss.insertSheet('How it works');
  info.getRange('A8').setValue('Intake URL (leave this alone):');
  info.getRange('A9').setValue(url);
  syncApproved();
  return url;
}

function slugFor(title, id) {
  var s = String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  return (s || 'release') + '-' + String(id || '').slice(0, 6);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var data = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var q = ss.getSheetByName(QUEUE_TAB) || ss.insertSheet(QUEUE_TAB, 0);
    var id = String(data.id || '');
    if (!id) return reply({ ok: false, error: 'no id' });

    var last = Math.max(q.getLastRow(), 1);
    var ids = last > 1 ? q.getRange(2, 1, last - 1, 1).getValues() : [];
    var rowIndex = 0;
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === id) { rowIndex = i + 2; break; }
    }
    var row = [
      id,
      data.received || new Date().toISOString(),
      data.title || '',
      data.category || data.beat || '',
      data.summary || '',
      data.body || '',
      data.company || '',
      data.contact_name || '',
      data.contact_email || '',
      data.image_url || '',
      'Pending',
      SITE + '/press-release/' + slugFor(data.title, id) + '/',
      data.image_alt || '',
      data.image_credit || '',
      data.source_url || '',
      data.industry || '',
      data.features || '',
      data.tags || ''
    ];
    if (rowIndex) {
      // keep whatever decision he has already made, and keep the id
      row[10] = q.getRange(rowIndex, 11).getValue() || 'Pending';
      q.getRange(rowIndex, 1, 1, row.length).setValues([row]);
    } else {
      q.appendRow(row);
    }
    return reply({ ok: true, row: rowIndex || q.getLastRow() });
  } catch (err) {
    return reply({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function syncApproved() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var q = ss.getSheetByName(QUEUE_TAB);
  if (!q) return;
  var last = q.getLastRow();
  var rows = last > 1 ? q.getRange(2, 1, last - 1, HEADERS.length).getValues() : [];
  var approved = [];
  var now = new Date().toISOString().slice(0, 10);
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var decision = String(r[10] || '').trim().toLowerCase();
    if (decision !== 'approve' && decision !== 'approved') continue;
    approved.push([r[0], now, r[2], r[3], r[4], r[5], r[6], r[9], r[11], r[12], r[13], r[14], r[15], r[16], r[17]]);
  }
  var pub = SpreadsheetApp.openById(PUBLIC_SHEET_ID);
  var sheet = pub.getSheetByName('Approved') || pub.insertSheet('Approved');
  sheet.clearContents();
  sheet.getRange(1, 1, 1, PUBLIC_HEADERS.length).setValues([PUBLIC_HEADERS]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  if (approved.length) sheet.getRange(2, 1, approved.length, PUBLIC_HEADERS.length).setValues(approved);
  SpreadsheetApp.flush();
}
