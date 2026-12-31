include("Reprodutor.js");function onNoteOn()
{
    // só pasan as notas internas do reprodutor (canle 16);
    // as notas externas úsanse como control MIDI
    if (Message.getChannel() != 16)
    {
        Message.ignoreEvent(true);
        queueMidi(Message.getNoteNumber());
    }
}function onNoteOff()
{
    if (Message.getChannel() != 16)
        Message.ignoreEvent(true);
}function onController()
{
    if (Message.getControllerValue() > 0)
        queueMidi(1000 + Message.getControllerNumber());
}
 function onTimer()
{
	
}
 function onControl(number, value)
{
	
}
 