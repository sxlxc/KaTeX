// macOS only. Run "pnpm review:offline" with compiled MATH profiles, then:
// clang -fobjc-arc -framework WebKit -framework Cocoa -Wno-deprecated-declarations tools/check-paint.m -o /tmp/check-paint
// /tmp/check-paint
//
// The offscreen WebView paints actual glyphs. A zero-advance accent can exist
// in the DOM with the correct dimensions but never appear in the bitmap.
#import <WebKit/WebKit.h>

static NSString *js(WebView *view, NSString *script) {
    return [view stringByEvaluatingJavaScriptFromString:script];
}

static BOOL waitFor(WebView *view, NSString *condition) {
    NSDate *deadline = [NSDate dateWithTimeIntervalSinceNow:10];
    do {
        [NSRunLoop.mainRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:0.02]];
        if ([js(view, condition) isEqualToString:@"true"]) return YES;
    } while (deadline.timeIntervalSinceNow > 0);
    return NO;
}

static BOOL hasRedInk(NSBitmapImageRep *image, NSInteger cell, NSInteger count) {
    NSInteger x0 = cell * image.pixelsWide / count;
    NSInteger x1 = (cell + 1) * image.pixelsWide / count;
    NSInteger ink = 0;
    for (NSInteger y = 0; y < image.pixelsHigh; y++) {
        @autoreleasepool {
            for (NSInteger x = x0; x < x1; x++) {
                NSColor *c = [image colorAtX:x y:y];
                if (c.redComponent > 0.75 && c.greenComponent < 0.6 &&
                    c.blueComponent < 0.6 && ++ink >= 3) return YES;
            }
        }
    }
    return NO;
}

int main(void) {
    @autoreleasepool {
        NSArray *cases = @[@"\\hat a", @"\\bar x", @"\\vec v", @"\\dot y",
                           @"\\widehat{A}", @"\\overbrace{x}"];
        NSString *json = [[NSString alloc] initWithData:
            [NSJSONSerialization dataWithJSONObject:cases options:0 error:nil]
            encoding:NSUTF8StringEncoding];
        NSString *html = [NSString stringWithContentsOfFile:@"build/review.html"
            encoding:NSUTF8StringEncoding error:nil];
        // The proof sheet is self-contained. Allow only embedded assets.
        if (![html containsString:@"<head>"]) {
            fprintf(stderr, "Missing or invalid build/review.html. Run pnpm review:offline first.\n");
            return 1;
        }
        html = [html stringByReplacingOccurrencesOfString:@"<head>" withString:
            @"<head><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; "
             "script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data:\">"];
        NSRect frame = NSMakeRect(0, 0, cases.count * 160, 160);
        WebView *view = [[WebView alloc] initWithFrame:frame frameName:nil groupName:nil];
        [view.mainFrame loadHTMLString:html baseURL:nil];
        if (!waitFor(view, @"typeof profiles !== 'undefined' && typeof katex !== 'undefined'")) {
            fprintf(stderr, "Could not load build/review.html. Run pnpm review:offline first.\n");
            return 1;
        }
        NSInteger count = js(view, @"profiles.length").integerValue;
        if (!count) {
            fprintf(stderr, "No MATH profiles in build/review.html\n");
            return 1;
        }
        NSInteger failures = 0;
        for (NSInteger i = 0; i < count; i++) {
            NSString *family = js(view, [NSString stringWithFormat:
                @"(() => {"
                 "const mathFont = profiles[%ld]; window.paintReady = false;"
                 "document.body.replaceChildren();"
                 "document.body.style.cssText = 'display:flex;background:white;color:black;font-size:56px';"
                 "for (const tex of %@) {"
                 "  const cell = document.createElement('div');"
                 "  cell.style.cssText = 'flex:1;display:grid;place-items:center;overflow:hidden';"
                 "  document.body.append(cell);"
                 "  katex.render(tex, cell, {mathFont, output:'html'});"
                 "  for (const mark of cell.querySelectorAll('.accent-body, .svg-align'))"
                 "    mark.style.color = 'red';"
                 "}"
                 "document.body.offsetHeight;"
                 "document.fonts.load('56px \"'+mathFont.family+'\"').then(faces => {"
                 "  if (faces.length) document.fonts.ready.then(() => window.paintReady = true);"
                 "});"
                 "return mathFont.family; })()", (long)i, json]);
            if (!family.length || !waitFor(view, @"window.paintReady")) {
                fprintf(stderr, "Profile %ld failed to render or load its font\n", (long)i);
                return 1;
            }
            NSBitmapImageRep *image = [view bitmapImageRepForCachingDisplayInRect:frame];
            [view cacheDisplayInRect:frame toBitmapImageRep:image];
            for (NSUInteger j = 0; j < cases.count; j++) {
                if (!hasRedInk(image, j, cases.count)) {
                    fprintf(stderr, "%s missing ink for %s\n", family.UTF8String,
                            [cases[j] UTF8String]);
                    failures++;
                }
            }
        }
        printf("%ld profiles, %lu probes, %ld missing marks\n",
               (long)count, (unsigned long)(count * cases.count), (long)failures);
        return failures ? 1 : 0;
    }
}
