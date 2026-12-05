using Awc.Blazor.Internal.Forms;
using Awc.Blazor.Internal.Protocol;

namespace Awc.Blazor.Components;

public sealed partial class MdTextField
{
    private sealed partial class BindingSession
    {
        private SubmitBindingGate? _submitGate;
        private SubmitBindingGate SubmitGate => _submitGate ??= new(
            _field.Services, () => (Generation, Revision, _parameters.Form), SendAsync,
            () => _disposed, _field.DispatchExceptionAsync);

        private void RecordSubmitAcceptance(EditMessage edit) =>
            SubmitGate.Accept(new(edit.BindingGeneration, edit.BaseRevision, edit.Sequence));

        private void RequestSubmit(SubmitRequestedMessage request) => SubmitGate.Request(request);

        private void CancelSubmit() => _submitGate?.Cancel();
    }
}
