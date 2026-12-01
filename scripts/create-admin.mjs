// Creates an admin, or sets a new password for an existing one. Run: npm run db:create-admin
// With --reset (npm run db:reset-admin-password) it only changes the password of an admin that
// already exists, and never creates one.
// Asks for the email and password in the terminal. The password is never echoed, printed or
// logged; only its bcrypt hash is stored.
import readline from "node:readline/promises";
import bcrypt from "bcryptjs";
import pg from "pg";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set (put it in .env.local).");
if (!process.stdin.isTTY) {
  console.error("Run this in an interactive terminal (PowerShell, cmd or a normal shell), so the password can be typed hidden.");
  process.exit(1);
}

const reset = process.argv.includes("--reset");

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
let hidden = false;
// Readline echoes typed keys through this method; skip it while the password is typed.
rl._writeToOutput = (s) => {
  if (!hidden) rl.output.write(s);
};

async function askHidden(prompt) {
  rl.output.write(prompt);
  hidden = true;
  const answer = await rl.question("");
  hidden = false;
  rl.output.write("\n");
  return answer;
}

const email = (await rl.question("Admin email: ")).trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
  console.error("That is not a valid email address.");
  process.exit(1);
}
const password = await askHidden(`${reset ? "New password" : "Password"} (at least 12 characters): `);
if (password.length < 12 || password.length > 72) {
  // bcrypt only uses the first 72 bytes, so longer passwords would be silently cut.
  console.error("The password must be 12 to 72 characters long.");
  process.exit(1);
}
if ((await askHidden("Type the password again: ")) !== password) {
  console.error("The passwords do not match.");
  process.exit(1);
}
rl.close();

const url = new URL(process.env.DATABASE_URL);
url.searchParams.set("sslmode", "verify-full");
const client = new pg.Client({ connectionString: url.toString() });
await client.connect();
try {
  const hash = await bcrypt.hash(password, 12);
  if (reset) {
    const { rowCount } = await client.query("update admins set password_hash = $2 where email = $1", [email, hash]);
    if (rowCount === 0) {
      console.error(`No admin with the email ${email}. Nothing was changed.`);
      process.exitCode = 1;
    } else {
      console.log(`Password updated for: ${email}`);
    }
  } else {
    const { rows } = await client.query(
      `insert into admins (email, password_hash) values ($1, $2)
       on conflict (email) do update set password_hash = excluded.password_hash
       returning (xmax = 0) as created`,
      [email, hash],
    );
    console.log(rows[0].created ? `Admin created: ${email}` : `Password updated for: ${email}`);
  }
} finally {
  await client.end();
}
