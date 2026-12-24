# Website Launch Checker

Check a website folder for common mistakes before customers see them.

## What it finds

- Links and images that point to missing files
- File names with the wrong capital letters, which can work on your computer but break online
- Images without alt text
- Missing or repeated page titles, and missing search descriptions
- Missing phone-size and language settings
- Links that go nowhere, and leftover text such as "Lorem ipsum" or "Your business name"

## Use it

You need [Node.js](https://nodejs.org) 22 or newer. There is nothing else to install.

1. Download this repo with **Code > Download ZIP**, then unzip it.
2. Open a terminal in the folder and run this with the location of your website:

```
node check-site.mjs path/to/your/website
```

It only reads files. It changes nothing and sends nothing anywhere.

## What it cannot do

- It checks HTML files, so it cannot see pages that JavaScript builds in the browser, or a site that lives only in Wix, Squarespace or Shopify.
- It does not test links to other websites, forms, colors or page speed.
- Some results are suggestions. "Coming soon" may be exactly what you meant to say.

A clean result is a good start, not a promise. Open the site on a phone too.

## Contributing

Useful next steps: checking `#section` links, form labels and images listed in CSS. Add a test for each new check and run `node --test`.

## Related

[Small Business Claude Kit](https://github.com/Crongalmest/small-business-claude-kit): Claude Code skills and a beginner's guide for small business owners.

This project was built with help from Claude. It is new, so please [report anything confusing or wrong](https://github.com/Crongalmest/website-launch-checker/issues).

## License

[MIT](LICENSE)
