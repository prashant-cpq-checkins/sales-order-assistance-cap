sap.ui.define([], function () {
  "use strict";

  const escapeHtml = (text) => text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  const inline = (text) => escapeHtml(text)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");

  const isTableRow = (line) => /^\s*\|.*\|\s*$/.test(line);
  const isDivider = (line) => /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(line) && line.includes("-");
  const splitCells = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
  const bullet = /^\s*[-*]\s+(.*)$/;
  const numbered = /^\s*\d+[.)]\s+(.*)$/;
  const heading = /^#{1,6}\s+(.*)$/;

  const renderTable = (rows) => {
    const head = splitCells(rows[0]);
    const body = rows.slice(isDivider(rows[1] || "") ? 2 : 1).map(splitCells);
    const header = "<tr>" + head.map((cell) => "<th>" + inline(cell) + "</th>").join("") + "</tr>";
    const lines = body.map((row) => "<tr>" + row.map((cell) => "<td>" + inline(cell) + "</td>").join("") + "</tr>");
    return "<table><thead>" + header + "</thead><tbody>" + lines.join("") + "</tbody></table>";
  };

  const renderList = (lines, tag, pattern) =>
    "<" + tag + ">" + lines.map((line) => "<li>" + inline(line.match(pattern)[1]) + "</li>").join("") + "</" + tag + ">";

  return {
    escapeHtml: escapeHtml,

    render: function (source) {
      const lines = String(source == null ? "" : source).replace(/\r/g, "").split("\n");
      const blocks = [];
      let index = 0;

      while (index < lines.length) {
        const line = lines[index];

        if (!line.trim()) {
          index += 1;
        } else if (isTableRow(line)) {
          const rows = [];
          while (index < lines.length && isTableRow(lines[index])) {
            rows.push(lines[index]);
            index += 1;
          }
          blocks.push(renderTable(rows));
        } else if (bullet.test(line) || numbered.test(line)) {
          const pattern = bullet.test(line) ? bullet : numbered;
          const items = [];
          while (index < lines.length && pattern.test(lines[index])) {
            items.push(lines[index]);
            index += 1;
          }
          blocks.push(renderList(items, pattern === bullet ? "ul" : "ol", pattern));
        } else if (heading.test(line)) {
          blocks.push("<p><strong>" + inline(line.match(heading)[1]) + "</strong></p>");
          index += 1;
        } else {
          const paragraph = [];
          while (
            index < lines.length &&
            lines[index].trim() &&
            !isTableRow(lines[index]) &&
            !bullet.test(lines[index]) &&
            !numbered.test(lines[index]) &&
            !heading.test(lines[index])
          ) {
            paragraph.push(inline(lines[index]));
            index += 1;
          }
          blocks.push("<p>" + paragraph.join("<br>") + "</p>");
        }
      }

      return blocks.join("");
    }
  };
});
