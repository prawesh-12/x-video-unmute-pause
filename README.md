<p align="center">
  <img src="extension/icons/icon128.png" width="96" alt="">
</p>

<h1 align="center">X Video Pause &amp; Unmute</h1>

<p align="center">
  Keyboard shortcuts for videos on X (Twitter). Press <b>U</b> to mute or unmute. Press <b>Y</b> to pause or play.<br>
  You don't need the mouse.
</p>

<!-- To show a video with sound here instead of the GIF, upload assets/demo.mp4 in GitHub's README editor and paste the github.com/user-attachments link it gives you in place of the GIF. -->
<p align="center">
  <img src="assets/demo.gif" width="800" alt="Demo: X without the extension, then with it. U mutes and unmutes the video, Y pauses and plays it.">
</p>

## Why

On X in a desktop browser, you control videos with the mouse.

- **Videos start muted.** Each video plays without sound when you scroll to it. To hear it, you find and click its small speaker button.
- **Pausing takes a click too.** You move the cursor to the video each time you want to stop or start it.
- **X's video keys don't work well.** X lists <kbd>k</kbd> and <kbd>Space</kbd> for pause and <kbd>m</kbd> for mute. They only act on a post you first select with <kbd>j</kbd>. When I tried them in December 2026, <kbd>k</kbd> jumped to the previous post, <kbd>Space</kbd> scrolled the page, and <kbd>m</kbd> left the video muted.
- **On X, <kbd>u</kbd> mutes an account.** It mutes whoever wrote the selected post, and it's easy to press by mistake.

The extension adds two keys that control the video you're looking at. You don't select or click anything first.

## Shortcuts

| Key | What it does |
| :-: | --- |
| <kbd>U</kbd> | Mutes or unmutes videos. |
| <kbd>Y</kbd> | Pauses or plays the video you're looking at. It plays with sound, and other videos pause. |

The shortcuts work on every x.com and twitter.com page, such as the home feed, a post, a profile or search.

## What it does

- **Sound is on by default.** Videos play with sound, so you don't click the speaker button on each post.
- **<kbd>U</kbd> never mutes an account.** The extension stops X from seeing <kbd>U</kbd> and <kbd>Y</kbd>, so pressing them only changes videos.
- **Typing still works.** The shortcuts turn off while you type in a post, a reply, a direct message or the search box. They also ignore key combinations with <kbd>Ctrl</kbd>, <kbd>Cmd</kbd> or <kbd>Alt</kbd>.
- **X's speaker button stays in sync.** The extension presses X's own speaker button, so X's player always shows the right state. If you click the speaker button yourself, the extension keeps your choice.
- **It collects nothing.** It asks for no permissions, sends no data and makes no network requests. It runs only on x.com and twitter.com.

> [!NOTE]
> Chrome blocks sound on a page until you click or press a key on it. After your first click or key press, videos play with sound.

> [!TIP]
> To stop videos from playing on their own as you scroll, turn off autoplay in X. Open **Settings and privacy**, then **Accessibility, display, and languages**, then **Data usage**, and set **Autoplay** to **Never**. <kbd>Y</kbd> still plays the video you're looking at, with sound.

## Install

The extension isn't in the Chrome Web Store yet, so you install it in developer mode. This works in Chrome, Brave, Edge and other browsers built on Chromium.

1. Clone this repository, or [download it as a zip file](https://github.com/prawesh-12/x-video-unmute-pause/archive/refs/heads/main.zip) and unzip it.
   ```bash
   git clone https://github.com/prawesh-12/x-video-unmute-pause.git
   ```
2. Open `chrome://extensions`. In Brave, open `brave://extensions`. In Edge, open `edge://extensions`.
3. Turn on **Developer mode** in the top right corner.
4. Click **Load unpacked** and select the `extension` folder inside the project folder.
5. Reload any open x.com tabs.

To update the extension, run `git pull` or download the zip file again. Then click the reload button on the extension's card in `chrome://extensions`.

If you installed a version from before December 2026, you loaded the whole project folder. Remove that copy in `chrome://extensions`, then load the `extension` folder.

## Project structure

```
x-video-unmute-pause/
├── extension/            # the folder you load in the browser
│   ├── manifest.json     # tells the browser which sites the extension runs on
│   ├── content.js        # the code that runs on x.com
│   └── icons/            # the extension icon in 16, 48 and 128 pixel sizes
└── assets/               # the demo video and GIF for this README
```

## Contributing

If X changes its video player and a shortcut stops working, please [open an issue](https://github.com/prawesh-12/x-video-unmute-pause/issues). Include the page URL and the key you pressed. Pull requests are welcome.

## License

MIT License.
