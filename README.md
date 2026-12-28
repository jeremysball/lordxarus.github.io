# jeremyball.me

Open [A rounding error the tests missed](https://jeremyball.me/notes/mutation-testing-javascript/) and uncheck **Show the 2 MiB comparison**. Both rounding rules pass at 1 MiB. Check the box again to see `Math.round` fail with 67% instead of 66%.

This static site also hosts the [Glass audio player](https://jeremyball.me/glass/). [Hearth](https://hearth.jeremyball.me/), a self-hosted baby tracker, has its own site.

## Preview locally

Run this command from the repository root.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [the local article](http://127.0.0.1:8000/notes/mutation-testing-javascript/) in your browser.
