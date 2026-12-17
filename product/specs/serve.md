# Serve

### Directory HTTP requests

The directory server serves regular files from its granted directory and its subdirectories. It uses the filename extension to select the content type for stylesheets, images, fonts, scripts, and other files. When a filename identifies an image and its bytes have a PNG signature, the response uses `image/png`. A slash-terminated directory URL serves that directory's regular `index.html` if it has one. For a usable index at a slashless directory URL, the server returns `308 Permanent Redirect` to the same-origin URL with a trailing slash and the original query. Relative links and assets then resolve under that directory. A directory without a usable index returns `404 Not Found`. Directory listings are unavailable.

The `Host` and any nonempty `Origin` must identify loopback addresses or the server returns `403 Forbidden`. The server ignores the query string during file lookup and decodes each path segment once. An invalid request target, a broken percent escape, or a decoded NUL returns `400 Bad Request`. A decoded segment starting with a dot, an encoded path separator, or a backslash returns `404 Not Found`. Missing files, nonregular files, and symlinks that resolve outside the grant also return `404 Not Found`. If the granted directory is replaced, requests to that grant return `404 Not Found`.

When the serving host has native confinement available, the operating system keeps file and index resolution beneath the granted directory. Contained relative symlinks can be served. A path refused by confinement returns `404 Not Found`, with no second attempt through the compatibility checks. Each serving host uses its own capability.

When native confinement is unavailable, directory serving still works. The compatibility checks verify the resolved path, directory identity, and file identity, and refuse to follow a final symlink when opening the resolved file. Concurrent ancestor changes can race those separate checks.

A satisfiable single byte range returns `206 Partial Content` with the requested bytes and a `Content-Range` header. An unsatisfiable range returns `416 Range Not Satisfiable` with the file size. Malformed and multiple ranges are ignored. Full and partial file downloads declare the expected number of bytes in `Content-Length`. File responses carry `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy: no-referrer`.

An unexpected I/O failure before the response starts returns `500 Internal Server Error` with the body `internal error`. For a full or partial file response with a body, this includes a failure on the first read and a file that shrinks to the point where that read yields no bytes. If the response has started, a read failure or an end of file before the expected byte count cuts off the transfer. Later requests can still be served.
