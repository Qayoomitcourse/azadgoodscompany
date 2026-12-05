# Invoice and receipt image fixes

## Invoice
- Corrected the PDF text sanitizing expression. The previous expression removed lowercase letters, which made names such as `Miss Mehar` appear as `MM` and the association name appear as initials.
- The invoice now prints the full heading `Karachi Beach Residency Association`.
- Added complete bill-to name, flat number/type, invoice month, invoice number, issue date and due date.
- Added an itemized table with `Sr. No.`, `Description of Charges`, and `Amount (PKR)`.
- Carried-forward arrears appear as a separately numbered line before current-period charges.
- The total payable and Admin / Karachi Beach Residency Association authorization block remain visible.

## Receipt image error
- The receipt image renderer now explicitly receives the app's bundled font files for English and Urdu output.
- This prevents next/og from trying to resolve its default Noto Sans font through a Windows `file:` URL containing escaped path characters, the source of the reported `ERR_INVALID_URL` error.

## Log messages
- `GET /manifest.webmanifest 200`, `GET /receipt/1 200`, `POST /receive 303`, and `GET /receipt/1/pdf 200` are normal successful responses.
- `GET /receipt/1/image 500` was the actual application error and is addressed by the bundled-font change.
- The Node warning `--localstorage-file was provided without a valid path` is separate from the receipt rendering code. If it continues, check the Windows `NODE_OPTIONS` environment variable and remove an invalid `--localstorage-file` entry. In Command Prompt, run `echo %NODE_OPTIONS%`; for the current terminal session, `set NODE_OPTIONS=` and restart `npm run dev`.

## Verification
- The four changed TypeScript/TSX files passed TypeScript transpilation syntax checks.
- A full project typecheck/build was not possible in this workspace because project dependencies are not installed.
