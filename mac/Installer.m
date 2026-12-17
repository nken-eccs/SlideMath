#import <Cocoa/Cocoa.h>

static NSString *L(NSString *ja, NSString *en) {
    return [NSLocale.preferredLanguages.firstObject.lowercaseString hasPrefix:@"ja"] ? ja : en;
}

static NSAlert *panel(NSString *title, NSString *body, NSArray<NSString *> *buttons) {
    NSAlert *alert = [NSAlert new];
    alert.messageText = title;
    alert.informativeText = body;
    for (NSString *label in buttons) [alert addButtonWithTitle:label];
    return alert;
}

static BOOL running(NSString *identifier) {
    return [NSRunningApplication runningApplicationsWithBundleIdentifier:identifier].count > 0;
}

// Read the pipe while the process runs so a verbose npm failure cannot block it.
static NSString *runSetup(BOOL remove) {
    NSTask *task = [NSTask new];
    task.executableURL = [NSURL fileURLWithPath:@"/bin/zsh"];
    task.currentDirectoryURL = NSBundle.mainBundle.resourceURL;
    task.arguments = @[@"-f", remove ? @"Uninstall.command" : @"Install.command"];
    NSMutableDictionary *env = NSProcessInfo.processInfo.environment.mutableCopy;
    env[@"SLIDEMATH_LANGUAGE"] = L(@"ja", @"en");
    task.environment = env;
    NSPipe *output = [NSPipe pipe], *input = [NSPipe pipe];
    task.standardOutput = output;
    task.standardError = output;
    task.standardInput = input;
    NSError *error = nil;
    if (![task launchAndReturnError:&error]) return error.localizedDescription;
    if (remove) [input.fileHandleForWriting writeData:[@"YES\n" dataUsingEncoding:NSUTF8StringEncoding] error:NULL];
    [input.fileHandleForWriting closeFile];
    NSData *bytes = [output.fileHandleForReading readDataToEndOfFile];
    [task waitUntilExit];
    if (task.terminationStatus == 0) return nil;
    NSString *log = [[NSString alloc] initWithData:bytes encoding:NSUTF8StringEncoding] ?: @"";
    if (log.length > 850) log = [log substringFromIndex:log.length - 850];
    return log.length ? log : L(@"インストール先とネットワーク接続をご確認ください。", @"Check the install location and your network connection.");
}

int main(void) {
    @autoreleasepool {
        NSApplication *app = NSApplication.sharedApplication;
        [app setActivationPolicy:NSApplicationActivationPolicyRegular];
        [app activateIgnoringOtherApps:YES];
        NSString *cancel = L(@"キャンセル", @"Cancel");
        NSString *close = L(@"閉じる", @"Close");
        NSString *uninstall = L(@"アンインストール", @"Uninstall");
        NSString *version = [NSBundle.mainBundle objectForInfoDictionaryKey:@"CFBundleShortVersionString"];
        BOOL installed = [NSFileManager.defaultManager fileExistsAtPath:
            [NSHomeDirectory() stringByAppendingPathComponent:@"Library/Application Support/SlideMath Editor/package.json"]];
        NSMutableArray *buttons = [@[L(@"インストール", @"Install"), cancel] mutableCopy];
        if (installed) [buttons addObject:uninstall];
        NSString *info = L(@"PowerPoint と SlideMath Editor を終了してください。Node.js 20 以降と npm が必要です。\n\n必要なライブラリをダウンロードし、ホームフォルダの「アプリケーション」に SlideMath Editor をインストールします。\n\nPowerPoint にアドインを登録し、ログインキーチェーンで localhost への接続に限り専用の証明書を信頼するよう設定します。",
                           @"Quit PowerPoint and SlideMath Editor. You’ll need Node.js 20 or later with npm.\n\nSetup downloads the required libraries and installs SlideMath Editor in ~/Applications.\n\nIt registers the PowerPoint add-in and configures your login keychain to trust a dedicated certificate for localhost SSL only.");
        while (YES) {
            NSAlert *start = panel([@"SlideMath " stringByAppendingString:version], info, buttons);
            NSModalResponse response = [start runModal];
            BOOL remove = installed && response == NSAlertThirdButtonReturn;
            if (!remove && response != NSAlertFirstButtonReturn) return 0;
            if (running(@"com.microsoft.Powerpoint") || running(@"local.slidemath.launcher")) {
                [panel(L(@"使用中のアプリがあります", @"An app is still running"),
                       L(@"作業内容を保存し、PowerPoint と SlideMath Editor を終了してから、もう一度お試しください。", @"Save your work, then quit PowerPoint and SlideMath Editor before trying again."), @[@"OK"]) runModal];
                continue;
            }
            if (remove) {
                NSAlert *confirm = panel(L(@"SlideMath を削除しますか？", @"Remove SlideMath?"),
                    L(@"アプリ、アドイン、ローカルサーバーと専用の証明書を削除します。スライドに挿入した数式は残ります。", @"The app, add-in, local server and certificate will be removed. Equations on your slides will remain."),
                    @[cancel,uninstall]);
                confirm.buttons.lastObject.hasDestructiveAction = YES;
                if ([confirm runModal] != NSAlertSecondButtonReturn) continue;
            }
            NSAlert *progress = panel(remove ? L(@"SlideMath を削除しています…", @"Removing SlideMath…") :
                L(@"SlideMath をインストールしています…", @"Installing SlideMath…"),
                L(@"キーチェーンの変更について macOS が確認を求めることがあります。", @"macOS may ask you to confirm a keychain change."), @[@"OK"]);
            progress.buttons.firstObject.hidden = YES;
            progress.buttons.firstObject.enabled = NO;
            NSProgressIndicator *bar = [[NSProgressIndicator alloc] initWithFrame:NSMakeRect(0,0,270,14)];
            bar.indeterminate = YES;
            progress.accessoryView = bar;
            [bar startAnimation:nil];
            __block NSString *failure;
            dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED,0), ^{
                NSString *result = runSetup(remove);
                dispatch_async(dispatch_get_main_queue(), ^{
                    failure = result;
                    [app stopModal];
                });
            });
            [progress runModal];
            [progress.window orderOut:nil];
            if (failure) {
                [panel(remove ? L(@"削除を完了できませんでした", @"Couldn’t finish removing SlideMath") :
                   L(@"インストールを完了できませんでした", @"Couldn’t finish installing SlideMath"), failure, @[close]) runModal];
                return 1;
            }
            if (remove) {
                [panel(L(@"SlideMath を削除しました", @"SlideMath was removed"), @"", @[close]) runModal];
            } else {
                [panel(L(@"インストールが完了しました", @"SlideMath is installed"),
                    L(@"メニューバーに ∫ が表示されたら、PowerPoint で［ホーム］→［SlideMath］を選択。\n\nMac の再起動後は、先に SlideMath Editor を起動してください。", @"When ∫ appears in the menu bar, choose Home → SlideMath in PowerPoint.\n\nAfter restarting your Mac, open SlideMath Editor first."), @[close]) runModal];
            }
            return 0;
        }
    }
}
