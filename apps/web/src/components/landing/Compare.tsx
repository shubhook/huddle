const COLUMNS = ["Huddle", "Group chat apps", "Work chat"];

const ROWS = [
  ["To join, people need", "Just a name", "Your phone number", "An account"],
  ["Deletes the whole chat on a timer", "If you want", "No", "No"],
  ["Old messages", "Gone when you delete it", "Kept forever", "Kept forever"],
  ["Price", "Free", "Free", "Per person"],
];

export function Compare() {
  return (
    <section className="section" id="compare">
      <h2 className="reveal">Why not a regular group chat?</h2>
      <div className="compare reveal">
        <table>
          <thead>
            <tr>
              <th aria-label="Question" />
              {COLUMNS.map((col) => (
                <th key={col} scope="col">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map(([label, ...cells]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {cells.map((cell, i) => (
                  <td key={COLUMNS[i]}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
