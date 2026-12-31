include("Reprodutor_castelan.js");function onNoteOn()
{
    // só pasan as notas internas do reprodutor (canle 16)
    if (Message.getChannel() != 16)
        Message.ignoreEvent(true);
}function onNoteOff()
{
    if (Message.getChannel() != 16)
        Message.ignoreEvent(true);
}function onController()
{
	
}
 function onTimer()
{
	
}
 function onControl(number, value)
{
	
}
 