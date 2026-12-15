import type { DocumentInlineAnnotation } from '@gitbook/api';

import { Blocks } from '../Blocks';
import type { InlineProps } from '../Inline';
import { Inlines } from '../Inlines';
import { getCommentMarkerProps } from '../utils';
import { AnnotationPopover } from './AnnotationPopover';
import { getAnnotationKind, getNodeFragmentByType } from '@/lib/document';

export function Annotation(props: InlineProps<DocumentInlineAnnotation>) {
    const { inline, context, document, children } = props;

    const fragment = getNodeFragmentByType(inline, 'annotation-body');
    const content = children ?? (
        <Inlines document={document} context={context} nodes={inline.nodes} ancestorInlines={[]} />
    );

    if (!fragment) {
        return <>{content}</>;
    }

    return (
        <AnnotationPopover
            kind={getAnnotationKind(inline)}
            body={
                // The app doesn't allow comments inside annotation bodies.
                <div
                    {...getCommentMarkerProps(context, 'data-comment-ignore')}
                    className="contents"
                >
                    <Blocks
                        document={document}
                        ancestorBlocks={[]}
                        context={context}
                        nodes={fragment.nodes}
                        style={['contents']}
                    />
                </div>
            }
        >
            {content}
        </AnnotationPopover>
    );
}
