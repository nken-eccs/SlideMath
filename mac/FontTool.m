// Local font catalog and outline service for a single selected typeface.
// No font files, file paths, or raw font tables are exposed to the webview.
#import <Cocoa/Cocoa.h>
#import <CoreText/CoreText.h>

static int output(id obj) {
    NSData *data=[NSJSONSerialization dataWithJSONObject:obj options:0 error:nil];
    if (!data || data.length>24*1024*1024) return 1;
    [NSFileHandle.fileHandleWithStandardOutput writeData:data];
    return 0;
}

int listFonts(void) {
    NSFontManager *manager=NSFontManager.sharedFontManager;
    NSMutableArray *list=[NSMutableArray array];
    NSMutableSet *seen=[NSMutableSet set];
    for (NSString *family in manager.availableFontFamilies) {
        NSString *local=[manager localizedNameForFamily:family face:nil] ?: family;
        for(NSArray *entry in [manager availableMembersOfFontFamily:family]){
            NSString *ps=entry[0], *style=entry[1];
            if(!ps.length || [seen containsObject:ps])continue;
            [seen addObject:ps];
            [list addObject:@[ps,family,local,style,[manager localizedNameForFamily:family face:style] ?: style]];
        }
    }
    // Some installed standalone faces aren't returned by the family query.
    for(NSString *ps in manager.availableFonts) {
        if([seen containsObject:ps])continue;
        NSFont *font=[NSFont fontWithName:ps size:12];
        if(!font) continue;
        [list addObject:@[ps,font.familyName ?: ps,font.familyName ?: ps,font.displayName ?: ps,font.displayName ?: ps]];
    }
    return output(list);
}

static NSString *slideMathOutline(CTLineRef line) {
    NSMutableString *d=[NSMutableString string];
    for (id item in (__bridge NSArray *)CTLineGetGlyphRuns(line)) {
        CTRunRef run=(__bridge CTRunRef)item;
        CTFontRef face=CFDictionaryGetValue(CTRunGetAttributes(run),kCTFontAttributeName);
        for(CFIndex i=0;i<CTRunGetGlyphCount(run);i++){
            CGGlyph glyph;
            CGPoint origin;
            CTRunGetGlyphs(run,CFRangeMake(i,1),&glyph);
            CTRunGetPositions(run,CFRangeMake(i,1),&origin);
            CGAffineTransform map=CGAffineTransformMake(1,0,0,-1,origin.x,-origin.y);
            CGPathRef path=CTFontCreatePathForGlyph(face,glyph,&map);
            if(!path)continue;
            CGPathApplyWithBlock(path,^(const CGPathElement *part){
                const CGPoint *p=part->points;
                const int counts[]={1,1,2,3,0};
                [d appendFormat:@"%c","MLQCZ"[part->type]];
                for(int k=0;k<counts[part->type];k++)
                    [d appendFormat:@"%.2f %.2f ",p[k].x,p[k].y];
            });
            CGPathRelease(path);
        }
    }
    return d;
}

int textPaths(void) {
    NSData *input=[NSFileHandle.fileHandleWithStandardInput readDataToEndOfFile];
    if(input.length>128*1024) return 1;
    NSDictionary *request=[NSJSONSerialization JSONObjectWithData:input options:0 error:nil];
    if(![request isKindOfClass:NSDictionary.class])return 1;
    NSString *ps=request[@"name"];
    NSArray *strings=request[@"strings"];
    if(![ps isKindOfClass:NSString.class]||ps.length>256||![strings isKindOfClass:NSArray.class]||strings.count>6500)return 1;
    NSFont *face=[NSFont fontWithName:ps size:1000];
    if(!face || ![face.fontName isEqual:ps])return 1;
    NSMutableArray *result=[NSMutableArray array];
    NSUInteger total=0,bytes=0;
    for(NSString *text in strings)@autoreleasepool {
        if(![text isKindOfClass:NSString.class] || (total+=text.length)>13000)return 1;
        NSAttributedString *s=[[NSAttributedString alloc] initWithString:text attributes:@{NSFontAttributeName:face}];
        CTLineRef line=CTLineCreateWithAttributedString((__bridge CFAttributedStringRef)s);
        if(!line)return 1;
        NSString *d=slideMathOutline(line);
        double width=CTLineGetTypographicBounds(line,NULL,NULL,NULL);
        CGRect bounds=CTLineGetBoundsWithOptions(line,kCTLineBoundsUseGlyphPathBounds);
        CFRelease(line);
        if((bytes+=d.length)>22000000)return 1;
        if(CGRectIsNull(bounds))bounds=CGRectZero;
        [result addObject:@[@(width),d,@(CGRectGetMaxY(bounds)),@(-CGRectGetMinY(bounds)),@(CGRectGetMinX(bounds)),@(CGRectGetMaxX(bounds))]];
    }
    return output(result);
}
